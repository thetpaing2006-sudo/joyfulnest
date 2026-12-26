(function(){
 const T=(en,my)=>document.documentElement.lang==="my"?my:en;
 const E=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
 const inviteCode=()=>{try{return sessionStorage.getItem("jn_invite")||""}catch{return ""}};
 const request=(path,options)=>window.JoyfulnestAPI.request(path,options);
 let dialog=null;
 function labels(){const page=document.getElementById("familySettingsPage");if(page&&!page.hidden&&window.JoyfulnestRegistration)selectSettingsTab(page.dataset.settingsTab||"general");const b=document.getElementById("openRegistration"),g=document.getElementById("googleAuthLabel");if(b)b.textContent=T("Create an account","အကောင့်အသစ်ဖွင့်ရန်");if(g)g.textContent=T("Sign in with Google","Google ဖြင့် ဝင်ရန်")}
 async function confirmSignedInGoogleLink(){
  if(dialog?.open)return;const d=E("dialog","registration-dialog");dialog=d;const title=E("h2","",T("Connect Google to your account","Google အကောင့် ချိတ်ဆက်ရန်")),message=E("p","form-message show"),confirm=E("button","auth-secondary",T("Confirm connection","ချိတ်ဆက်မှု အတည်ပြုရန်")),close=E("button","auth-secondary",T("Cancel","ပယ်ဖျက်ရန်"));confirm.type=close.type="button";confirm.disabled=true;close.onclick=()=>{d.close();location.replace("/")};d.append(title,message,confirm,close);document.body.append(d);d.addEventListener("close",()=>{d.remove();dialog=null},{once:true});d.showModal();
  try{const pending=await request("/auth/google/pending");message.textContent=T("Connect this verified Google email to your signed-in account: ","အတည်ပြုပြီးသော Google အီးမေးလ်ကို လက်ရှိအကောင့်နှင့် ချိတ်ဆက်ရန် — ")+pending.email;confirm.disabled=false;}catch(e){message.textContent=e.message;return}
  confirm.onclick=async()=>{confirm.disabled=true;try{await request("/auth/google/link-session",{method:"POST",body:{}});message.textContent=T("Google account connected. Returning to Joyfulnest…","Google အကောင့် ချိတ်ဆက်ပြီးပါပြီ။ Joyfulnest သို့ ပြန်သွားနေပါသည်…");location.replace("/");}catch(e){message.textContent=e.message;}};
 }
 async function linkExistingGoogle(){
  if(dialog?.open)return;const d=E("dialog","registration-dialog");dialog=d;
  const header=E("div","registration-heading"),title=E("h2","",T("Link your Google account","Google အကောင့် ချိတ်ဆက်ရန်")),close=E("button","auth-secondary",T("Close","ပိတ်ရန်"));close.type="button";close.onclick=()=>d.close();header.append(title,close);
  const explanation=E("p","",T("You already have a Joyfulnest account. Confirm its existing password once to use Google sign-in without creating a new account.","Joyfulnest အကောင့်ရှိပြီးသား ဖြစ်ပါသည်။ အကောင့်အသစ်မဖွင့်ဘဲ Google ဖြင့် ဝင်နိုင်ရန် မူလ Joyfulnest စကားဝှက်ကို တစ်ကြိမ် အတည်ပြုပါ။"));
  const email=E("p"),form=E("form","registration-form"),label=E("label","",T("Existing Joyfulnest password","မူလ Joyfulnest စကားဝှက်")),password=E("input"),submit=E("button","auth-secondary",T("Link and sign in","ချိတ်ဆက်၍ ဝင်ရန်")),message=E("p","form-message show");password.type="password";password.autocomplete="current-password";password.name="password";password.required=true;password.maxLength=128;password.spellcheck=false;password.setAttribute("autocapitalize","none");password.id="jnGoogleLinkPassword";const passwordRow=E("div");passwordRow.style.cssText="display:grid;grid-template-columns:minmax(0,1fr) 44px;gap:6px;align-items:center";const reveal=E("button","auth-secondary");reveal.type="button";reveal.style.cssText="width:44px;min-width:44px;min-height:44px;padding:0;display:grid;place-items:center";reveal.setAttribute("aria-controls",password.id);const syncReveal=()=>{const visible=password.type==="text";reveal.setAttribute("aria-pressed",String(visible));reveal.setAttribute("aria-label",visible?T("Hide password","စကားဝှက် ဖျောက်ရန်"):T("Show password","စကားဝှက် ပြရန်"));reveal.title=reveal.getAttribute("aria-label");reveal.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="3"/>'+(visible?'<path d="m3 3 18 18"/>':'')+'</svg>';};reveal.onclick=()=>{password.type=password.type==="password"?"text":"password";syncReveal()};syncReveal();passwordRow.append(password,reveal);label.append(passwordRow);submit.type="submit";submit.disabled=true;message.setAttribute("role","status");form.append(label,submit,message);d.append(header,explanation,email,form);document.body.append(d);d.addEventListener("close",()=>{password.value="";d.remove();dialog=null},{once:true});d.showModal();
  try{const pending=await request("/auth/google/pending");email.textContent=pending.email;submit.disabled=false;}catch(e){message.textContent=e.message;return}
  form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await request("/auth/google/link",{method:"POST",body:{password:password.value}});password.value="";location.replace("/");}catch(error){password.value="";password.type="password";syncReveal();message.textContent=error.status===401?T("Password could not be verified. Check the same email and password using normal Joyfulnest sign-in, then restart Google sign-in.","စကားဝှက် အတည်မပြုနိုင်ပါ။ တူညီသော အီးမေးလ်နှင့် စကားဝှက်ကို Joyfulnest ပုံမှန် Login တွင် စစ်ပြီး Google ဖြင့် ပြန်ဝင်ပါ။"):error.message;const retry=E("a","",T("Start Google sign-in again","Google ဖြင့် ပြန်ဝင်ပါ"));retry.href="/api/auth/google/start";form.append(retry);}};
 }
 async function open(google=false){if(dialog?.open)return;const d=E("dialog","registration-dialog jn-auth-registration");dialog=d;const title=E("h2","",T("Welcome to Joyfulnest","Joyfulnest မှ ကြိုဆိုပါတယ်")),intro=E("p","",T("Create your account first. Then find or create your family space.","အကောင့်အရင်ဖွင့်ပြီး မိသားစုအိမ် ရှာရန် သို့မဟုတ် ဖန်တီးရန် ရွေးပါ။"));const close=E("button","auth-secondary",T("Close","ပိတ်ရန်"));close.type="button";close.onclick=()=>d.close();const header=E("div","registration-heading");header.append(title,close);const form=E("form","registration-form"),message=E("p","form-message show");message.setAttribute("role","status");
 function field(name,label,type,min,max){const l=E("label","",label),v=E("input");v.name=name;v.type=type;v.required=true;if(min)v.minLength=min;if(max)v.maxLength=max;l.append(v);return {l,v}}
 const name=field("displayName",T("Full name","အမည်"),"text",2,100),family=field("familyName",T("Family name","မိသားစုအမည်"),"text",2,80),email=field("email",T("Email","အီးမေးလ်"),"email",0,254),password=field("password",T("Password (at least 12 characters)","စကားဝှက် (အနည်းဆုံး ၁၂ လုံး)"),"password",12,128);password.v.autocomplete="new-password";email.v.autocomplete="email";name.v.autocomplete="name";
 const mode=E("select");mode.setAttribute("aria-label",T("Family setup","မိသားစုချိတ်ဆက်ရန်"));for(const [value,label] of [["wait",T("Wait for an invitation","ဖိတ်ကြားမှု စောင့်ရန်")],["join",T("Join with invite code","ဖိတ်ကြားကုဒ်ဖြင့် ဝင်ရန်")],["create",T("Create a new family","မိသားစုအိမ်အသစ် ဖန်တီးရန်")]]){const o=E("option","",label);o.value=value;mode.append(o)}const code=field("inviteCode",T("Invitation code","ဖိတ်ကြားကုဒ်"),"text",32,32);const modeLabel=E("label","",T("Family setup","မိသားစုချိတ်ဆက်ရန်"));modeLabel.append(mode);
 const display=field("displayName",T("Display name","ပြသမည့်အမည်"),"text",2,100),birth=field("birthDate",T("Date of birth","မွေးသက္ကရာဇ်"),"date");birth.v.max=new Date().toISOString().slice(0,10);const selectField=(label,items)=>{const l=E("label","",label),v=E("select");v.required=true;for(const [key,title] of items){const o=E("option","",title);o.value=key;v.append(o)}l.append(v);return {l,v}};const gender=selectField(T("Gender","ကျား/မ"),[["",T("Select","ရွေးပါ")],["female",T("Female","မ")],["male",T("Male","ကျား")],["nonbinary","Nonbinary"],["self_described",T("Self-described","ကိုယ်တိုင်သတ်မှတ်")],["prefer_not_to_say",T("Prefer not to say","မဖော်ပြလိုပါ")]]),language=selectField(T("Preferred language","အသုံးပြုလိုသော ဘာသာစကား"),[["my","မြန်မာ"],["en","English"]]);language.v.value=document.documentElement.lang==="my"?"my":"en";const account=E("fieldset","jn-auth-step"),profile=E("fieldset","jn-auth-step"),step=E("p","jn-auth-step-label"),next=E("button","submit-button",T("Continue","ဆက်ရန်")),back=E("button","auth-secondary",T("Back","ပြန်ရန်"));step.setAttribute("aria-live","polite");next.type="submit";back.type="button";account.append(name.l,email.l);family.v.required=false;code.v.required=false;if(!google){const confirm=field("confirmPassword",T("Confirm password","စကားဝှက် ထပ်မံအတည်ပြုရန်"),"password",12,128);confirm.v.autocomplete="new-password";const match=()=>confirm.v.setCustomValidity(confirm.v.value===password.v.value?"":T("Passwords do not match.","စကားဝှက်များ မတူညီပါ။"));password.v.addEventListener("input",match);confirm.v.addEventListener("input",match);account.append(password.l,confirm.l);for(const [fieldItem,id] of [[password,"jnRegistrationPassword"],[confirm,"jnRegistrationConfirmPassword"]]){const input=fieldItem.v;input.id=id;const row=E("div","jn-auth-password-wrap"),eye=E("button","jn-auth-password-eye");eye.type="button";eye.setAttribute("aria-controls",id);const update=()=>{const show=input.type==="text";eye.setAttribute("aria-pressed",String(show));eye.setAttribute("aria-label",show?T("Hide password","စကားဝှက် ဖျောက်ရန်"):T("Show password","စကားဝှက် ပြရန်"));eye.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="3"/>'+(show?'<path d="m3 3 18 18"/>':'')+'</svg>'};eye.onclick=()=>{input.type=input.type==="password"?"text":"password";update()};update();fieldItem.l.append(row);row.append(input,eye)}}else{email.v.readOnly=true}profile.append(display.l,birth.l,gender.l,language.l);form.append(step,account,profile);
 const consent=E("label","registration-consent"),check=E("input");check.type="checkbox";check.required=true;consent.append(check,E("span","",T("I agree to store the account information I provide in Joyfulnest.","Joyfulnest တွင် မိမိပေးထားသော အကောင့်အချက်အလက်များကို သိမ်းဆည်းရန် သဘောတူပါသည်။")));const policy=E("a","",T("Read the Data Usage & Google Drive Policy","ဒေတာအသုံးပြုမှုနှင့် Google Drive မူဝါဒ ဖတ်ရန်"));policy.href="/data-usage.html";policy.target="_blank";policy.rel="noopener noreferrer";const save=E("button","submit-button",T("Create my family","မိသားစုအိမ် ဖန်တီးရန်"));save.type="submit";function sync(){family.l.style.display=mode.value==="create"?"":"none";family.v.required=mode.value==="create";code.l.style.display=mode.value==="join"?"":"none";code.v.required=mode.value==="join";save.textContent=mode.value==="create"?T("Create my family","မိသားစုအိမ် ဖန်တီးရန်"):T("Create account","အကောင့်ဖွင့်ရန်")}mode.onchange=sync;if(inviteCode()){mode.value="join";code.v.value=inviteCode()}else mode.value="wait";sync();profile.append(policy,consent,save,back);account.append(next);form.append(message);let page=1;function setStep(n){page=n;account.hidden=n!==1;account.disabled=n!==1;profile.hidden=n!==2;profile.disabled=n!==2;step.textContent=n===1?T("1 of 2 · Your account","၁ / ၂ · အကောင့်"):T("2 of 2 · Your profile","၂ / ၂ · ကိုယ်ရေးအချက်အလက်");d.scrollTop=0}back.onclick=()=>{setStep(1);name.v.focus()};setStep(1);
 if(!google){const link=E("a","auth-google",T("Register with Google","Google ဖြင့် အကောင့်ဖွင့်ရန်"));link.href="/api/auth/google/start";const logo=document.querySelector("#loginPage .auth-google svg")?.cloneNode(true);if(logo){logo.setAttribute("aria-hidden","true");logo.style.flexShrink="0";link.prepend(logo)}account.prepend(link)}
 d.append(header,intro,form);d.setAttribute("aria-label",title.textContent);d.addEventListener("close",()=>{password.v.value="";d.remove();dialog=null},{once:true});document.body.append(d);d.showModal();if(inviteCode())request("/auth/invite-preview",{method:"POST",body:{code:inviteCode()}}).then(v=>{intro.textContent=T("You are invited to ","သင့်အား ဖိတ်ကြားထားသည် — ")+v.familyName+" · "+v.inviter}).catch(()=>{});
 if(google){next.disabled=true;try{const p=await request("/auth/google/pending");email.v.value=p.email;name.v.value=p.name||"";display.v.value=p.name||"";next.disabled=false}catch(e){message.textContent=e.message;return}}
 form.onsubmit=async e=>{e.preventDefault();if(page===1){if(next.disabled)return;if(!display.v.value)display.v.value=name.v.value;setStep(2);display.v.focus();return}if(save.disabled)return;save.disabled=true;back.disabled=true;message.textContent=T("Creating your account…","အကောင့် ဖွင့်နေသည်…");try{const data=await request(google?"/auth/google/register":"/auth/register",{method:"POST",body:{fullName:name.v.value,displayName:display.v.value,birthDate:birth.v.value,gender:gender.v.value,preferredLanguage:language.v.value,mode:mode.value,inviteCode:code.v.value,familyName:family.v.value,email:email.v.value,password:google?undefined:password.v.value,acceptTerms:check.checked}});d.close();history.replaceState(null,"",location.pathname);if(!data.inviteInvalid)sessionStorage.removeItem("jn_invite");if(data.waiting)waiting(data.inviteInvalid);else showDashboard(data.user)}catch(e){message.textContent=e.message;save.disabled=false;back.disabled=false}}
 }

 // Shared notification interface, also usable from the waiting lobby.
 function watchInbox(host,inline,load,panel){
  let socket,key,deadline,retry,heartbeat,refresh,hiddenTimer,delayResetTimer,delay=2000,lastRead=0,lastSyncAllAt=0,expired=false;
  const identity=()=>{
   if(inline)return "waiting";
   const u=window.currentJoyfulnestUser;
   return u?.id?JSON.stringify([
    u.id,u.familyId,u.role
   ]):null;
  };
  const active=()=>!expired&&host.isConnected&&identity()&&!document.hidden&&navigator.onLine!==false;
  function stop(){
   if(!inline)window.JoyfulnestHubLiveHealth=null;
   clearTimeout(deadline);clearTimeout(retry);retry=null;clearTimeout(refresh);clearTimeout(hiddenTimer);clearTimeout(delayResetTimer);clearInterval(heartbeat);
   const old=socket;socket=null;key=null;old?.close();
  }
  function update(){
   clearTimeout(refresh);
   refresh=setTimeout(()=>{if(active()){lastRead=Date.now();load()}},250);
  }
  function syncAll(minIntervalMs=60000){
   const now=Date.now();
   if(now-lastRead>=15000)update();
   if(!inline&&now-lastSyncAllAt>=minIntervalMs){
    lastSyncAllAt=now;
    window.dispatchEvent(new Event("jn-live-hub"));
    window.dispatchEvent(new CustomEvent("jn-live-room",{detail:"all"}));
   }
  }
  function reconnect(){
   stop();if(!active())return;
   if(Date.now()-lastRead>45000)update();
   retry=setTimeout(()=>{retry=null;start()},delay+Math.random()*750);
   delay=Math.min(60000,delay*2);
  }
  function start(){
   if(!active()){stop();return}
   if(socket&&identity()===key||retry)return;
   stop();key=identity();
   const connectionIdentity=key;
   const connectionUser=window.currentJoyfulnestUser;
   const connectionUserId=connectionUser?.id;
   const connectionFamilyId=connectionUser?.familyId;
   const connectionRole=connectionUser?.role;
   let ws,pong=Date.now(),interactionCapability=false;
   try{
    const url=new URL("/api/auth/notifications/live",location.href);
    url.protocol=location.protocol==="https:"?"wss:":"ws:";
    ws=socket=new WebSocket(url);
   }catch{reconnect();return}
   deadline=setTimeout(()=>{if(socket===ws)reconnect()},12000);
   ws.onopen=()=>{
    if(socket!==ws)return;
    clearTimeout(deadline);clearTimeout(delayResetTimer);
    // Only reset backoff after the socket stays healthy for 15s (stops 2s-12s reconnect storms).
    delayResetTimer=setTimeout(()=>{if(socket===ws)delay=2000;},15000);
    pong=Date.now();
    try{ws.send("ping")}catch{}
    syncAll(60000);
    heartbeat=setInterval(()=>{
     if(document.hidden)return;
     if(!active()||key!==identity()){start();return}
     if(Date.now()-pong>75000){reconnect();return}
     try{ws.send("ping")}catch{reconnect()}
     // Recover a missed live signal without polling every 30 seconds.
     if(Date.now()-lastRead>=300000){update();if(!inline){window.dispatchEvent(new Event("jn-live-hub"));window.dispatchEvent(new CustomEvent("jn-live-room",{detail:"all"}));}}
    },30000);
   };
   ws.onmessage=e=>{
    if(socket!==ws)return;
    if(expired||identity()!==connectionIdentity){
     reconnect();
     return;
    }
    if(e.data==="hub-interactions-v1"&&!inline){
     interactionCapability=true;
     pong=Date.now();
     if(connectionUserId&&connectionFamilyId){
      window.JoyfulnestHubLiveHealth={
       userId:connectionUserId,
       familyId:connectionFamilyId,
       role:connectionRole,
       pongAt:pong,
       interactionCapability:true,
       socket:ws
      };
     }
     window.dispatchEvent(new Event("jn-live-hub-interactions"));
    }
    if(e.data==="pong"){
     pong=Date.now();
     if(!inline){
      if(connectionUserId&&connectionFamilyId){
       window.JoyfulnestHubLiveHealth={
        userId:connectionUserId,
        familyId:connectionFamilyId,
        role:connectionRole,
        pongAt:pong,
         interactionCapability,
        socket:ws
       };
      }
     }
    }
    if(e.data==="refresh")update();
    if(e.data==="hub"&&!inline)window.dispatchEvent(new Event("jn-live-hub"));
    if(e.data==="hub-interactions"&&!inline)
     window.dispatchEvent(new Event("jn-live-hub-interactions"));
    if(!inline&&["room-calendar","room-calendar-private","room-kitchen","room-personal","room-memories"].includes(e.data))window.dispatchEvent(new CustomEvent("jn-live-room",{detail:e.data.slice(5)}));
   };
   ws.onerror=()=>{if(socket===ws)reconnect()};ws.onclose=e=>{if(socket===ws){if(e.code!==1000&&e.code!==1001)console.debug("Live connection closed",e.code);reconnect()}};
  }
  function changed(){
   stop();closeAndClear();lastRead=0;lastSyncAllAt=0;start();
  }
  function closeAndClear(){
   panel.hidden=true;panel.querySelector(".registration-form")?.replaceChildren();
   const bell=host.querySelector(".jn-notification-launch");
   if(bell){bell.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';delete bell.dataset.unread;bell.setAttribute("aria-label",T("Notifications","အသိပေးချက်များ"));bell.setAttribute("aria-expanded","false")}
  }
  function visibility(){clearTimeout(hiddenTimer);if(document.hidden){hiddenTimer=setTimeout(stop,30000);return}if(socket?.readyState===WebSocket.OPEN){try{socket.send("ping")}catch{reconnect();return}syncAll(60000);}else start()}
  const events=[[document,"visibilitychange",visibility],[window,"online",start],[window,"offline",stop],[window,"pageshow",start],[window,"pagehide",stop]];
  function sessionExpired(){
   expired=true;
   stop();
   closeAndClear();
  }
  events.push([window,"jn-session-expired",sessionExpired]);
  if(!inline)events.push([window,"jn-session-change",changed]);
  for(const [target,name,fn] of events)target.addEventListener(name,fn);
  function dispose(){
   stop();for(const [target,name,fn] of events)target.removeEventListener(name,fn);
   panel.remove();
  }
  if(inline)host.closest("dialog")?.addEventListener("close",dispose,{once:true});
  start();
 }
 function openRecoveryReview(inv,check){
  if(dialog?.open)return;
  const r=check.recovery||{},d=E("dialog","registration-dialog"),form=E("section","registration-form"),status=E("p","form-message show"),error=E("p","form-message show");dialog=d;
  const button=(en,my)=>{const b=E("button","auth-secondary",T(en,my));b.type="button";return b};
  const start=button("Start Backup","အရန်သိမ်းဆည်းမှု စတင်ရန်"),refresh=button("Refresh status","အခြေအနေ ပြန်စစ်ရန်"),cancel=button("Cancel Recovery","ပြန်လည်ရယူမှု ပယ်ဖျက်ရန်"),close=button("Close","ပိတ်ရန်");
  status.setAttribute("role","status");error.setAttribute("role","alert");
  let job=r.job||null,busy=false,timer=null,polls=0,canSwitch=check.canSwitch===true;
  const switchBtn=button("Confirm & Switch Family","အတည်ပြုပြီး မိသားစုနေရာပြောင်းရန်");
  const switchNotice=E("p","",T(
   "Your existing photos will remain recoverable from Google Drive only.",
   "သင့်လက်ရှိထည့်ထားသော ပုံများကို Google Drive တွင်သာ ပြန်လည်ရယူနိုင်ပါမည်။"
  ));
  const progress=E("progress","jn-recovery-progress");
  progress.max=100;
  progress.style.cssText="width:100%;height:8px;accent-color:var(--accent,#648875)";
  progress.setAttribute("aria-label",T("Recovery progress","အရန်သိမ်းဆည်းမှု တိုးတက်မှု"));
  function active(){
   return !!job&&!job.switchedAt&&
    ["pending","verifying","verified"].includes(job.state)&&
    !(job.backupCompletedAt&&job.readbackCompletedAt);
  }
  function schedule(){
   clearTimeout(timer);
   if(!d.open||!active())return;
   timer=setTimeout(()=>{
    if(!d.open||!active())return;
    if(document.hidden||busy){schedule();return}
    polls++;
    act("recovery-status");
   },polls<10?30000:polls<20?60000:120000);
  }
  function renderProgress(){
   progress.hidden=!job||["cancelled","blocked"].includes(job.state);
   progress.removeAttribute("value");
   if(!job)return;
   if(job.state==="verified"&&job.backupCompletedAt&&job.readbackCompletedAt){
    progress.value=100;
   }else if(job.backupCompletedAt){
    // Readback has no page count in the status response.
    // Indeterminate progress avoids a fabricated percentage.
   }else if(job.state==="verified"){
    // Manifest backup may contain multiple pages per stage.
   }else if(Number(job.total)>0){
    progress.value=Math.min(99,Math.max(0,Number(job.verified)/Number(job.total)*100));
   }
  }
  const eligible=r.enabled&&check.currentFamily?.role==="owner"&&!r.ownershipTransferRequired&&!r.pendingUploads;
  function render(){
   const restartable=!job||job.state==="cancelled";
    start.textContent=job?.state==="cancelled"?T("Restart Backup","အရန်သိမ်းဆည်းမှု ပြန်စရန်"):T("Start Backup","အရန်သိမ်းဆည်းမှု စတင်ရန်");
    start.hidden=!restartable||!eligible;refresh.hidden=!job;cancel.hidden=!job||!!job.switchedAt||job.state==="cancelled";
   for(const b of [start,refresh,cancel])b.disabled=busy;
   start.disabled=busy||!restartable||!eligible;
   switchBtn.hidden=!canSwitch||!eligible||!job||!!job.switchedAt||job.state!=="verified"||!job.backupCompletedAt||!job.readbackCompletedAt;
   switchBtn.disabled=busy||switchBtn.hidden;
   switchNotice.hidden=switchBtn.hidden;
   for(const element of [start,refresh,cancel,switchBtn,switchNotice]){
    element.style.display=element.hidden?"none":"";
   }
   cancel.disabled=busy||cancel.hidden;

   renderProgress();
   if(!job){status.textContent=eligible?T("Ready to back up. Family edits will be locked during recovery.","အရန်သိမ်းရန် အသင့်ဖြစ်ပါပြီ။ လုပ်ဆောင်နေစဉ် မိသားစုအချက်အလက် ပြင်ဆင်မှုကို ပိတ်ထားပါမည်။"):T("Backup unavailable. Check ownership, pending uploads and recovery settings.","အရန်သိမ်း၍ မရသေးပါ။ ပိုင်ရှင်၊ တင်ဆဲဖိုင်များနှင့် ဆက်တင်များကို စစ်ဆေးပါ။");return}
   if(job.state==="cancelled")status.textContent=T("Recovery cancelled.","ပြန်လည်ရယူမှု ပယ်ဖျက်ပြီးပါပြီ။");
   else if(job.state==="blocked")status.textContent=T("Recovery blocked. No family switch performed by this screen.","ပြန်လည်ရယူမှု ရပ်တန့်နေပါသည်။ ဤမျက်နှာပြင်မှ မိသားစု မပြောင်းထားပါ။");
   else if(job.state==="verified"&&job.backupCompletedAt&&job.readbackCompletedAt)status.textContent=T("Backup Verified — Google Drive readback complete.","အရန်သိမ်းဆည်းမှု အတည်ပြုပြီး — Google Drive မှ ပြန်ဖတ်စစ်ဆေးပြီးပါပြီ။");
   else if(job.backupCompletedAt)status.textContent=T("Checking Google Drive backup…","Google Drive အရန်ဖိုင်များ ပြန်စစ်နေပါသည်…");
   else if(job.state==="verified")status.textContent=T("Backing up: ","အရန်သိမ်းနေသည် — ")+({albums:T("Albums","အယ်လ်ဘမ်များ"),media:T("Media","ဓာတ်ပုံနှင့် ဗီဒီယိုများ"),posts:T("Posts","ပို့စ်များ"),comments:T("Comments","မှတ်ချက်များ"),reactions:T("Reactions","တုံ့ပြန်မှုများ")}[job.backupStage]||T("Preparing","ပြင်ဆင်နေသည်"));
   else status.textContent=T("Checking original media: ","မူလဖိုင်များ စစ်နေသည် — ")+job.verified+" / "+job.total;
   if(job.failed)status.textContent+=" · "+T("Failed attempts: ","မအောင်မြင်သည့် အကြိမ် — ")+job.failed;
  }
  async function act(action){if(busy)return;busy=true;error.textContent="";render();try{const result=await request("/auth/invitation-inbox",{method:"POST",body:{id:inv.id,action,jobId:job?.id}});job=result.job;canSwitch=result.canSwitch===true}catch(e){error.textContent=e.message}finally{busy=false;render();schedule()}}
  switchBtn.onclick=async()=>{
   if(busy||switchBtn.hidden||!canSwitch)return;
   if(!window.confirm(T(
    "Leave your current family and join the invited family? Your existing photos will remain in Google Drive.",
    "လက်ရှိမိသားစုနေရာမှ ထွက်ပြီး ဖိတ်ခေါ်ထားသော မိသားစုနေရာသို့ ပြောင်းမည်လား။ မူလဓာတ်ပုံများ Google Drive တွင် ကျန်ရှိပါမည်။"
   )))return;
   busy=true;error.textContent="";render();
   try{
    const result=await request("/auth/invitation-inbox",{
     method:"POST",
     body:{id:inv.id,action:"switch-recovery",jobId:job.id,confirm:true}
    });
    if(!result.ok)throw Error(T("Switch unavailable","မိသားစုနေရာ ပြောင်း၍မရပါ။"));
    if(result.reauthRequired)window.alert(T(
     "Family switched. Please log in again.",
     "မိသားစုနေရာ ပြောင်းပြီးပါပြီ။ ပြန်လည်ဝင်ရောက်ပေးပါ။"
    ));
    location.reload();
   }catch(e){error.textContent=e.message;busy=false;canSwitch=false;render();}
  };
  start.onclick=()=>{polls=0;act("start-recovery")};refresh.onclick=()=>{polls=0;act("recovery-status")};cancel.onclick=()=>act("cancel-recovery");close.onclick=()=>d.close();
  form.append(E("h2","",T("Recovery backup","အရန်သိမ်းဆည်းမှု")),E("p","",check.currentFamily?.familyName||""),E("p","",T("Albums: ","အယ်လ်ဘမ် — ")+(r.albumCount??"—")+" · "+T("Media: ","မီဒီယာ — ")+(r.mediaCount??"—")),E("p","",T("Includes Living Room posts, comments and reactions. Switching requires separate confirmation after backup verification. Progress refreshes automatically while this window is open.","Living Room ပို့စ်၊ မှတ်ချက်နှင့် တုံ့ပြန်မှုများ ပါဝင်ပါသည်။ အရန်သိမ်းဆည်းမှု အတည်ပြုပြီးမှ မိသားစုနေရာ ပြောင်းရန် ထပ်မံအတည်ပြုရပါမည်။ ဤနေရာ ဖွင့်ထားစဉ် အခြေအနေကို အလိုအလျောက် ပြန်စစ်ပေးပါမည်။")),status,progress,error,switchNotice,switchBtn,start,refresh,cancel,close);
  d.append(form);document.body.append(d);d.addEventListener("close",()=>{clearTimeout(timer);d.remove();dialog=null},{once:true});render();d.showModal();
  if(active()&&!document.hidden)act("recovery-status");
  else schedule();
 }
 function notificationInbox(host,inline=false){
  if(host.querySelector(".jn-notification-launch"))return;
  const launch=E("button","auth-secondary jn-notification-launch",inline?"🔔":"");if(!inline)launch.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';launch.type="button";launch.setAttribute("aria-label",T("Notifications","အသိပေးချက်များ"));
  const panel=E("section","registration-form jn-notification-inbox"),heading=E("h3","",T("Notifications","အသိပေးချက်များ")),list=E("div","registration-form");panel.hidden=true;panel.append(heading,list);host.append(launch);if(inline)host.append(panel);else{document.body.append(panel);panel.style.cssText="position:fixed;z-index:1100;top:auto;right:auto;width:min(340px,calc(100vw - 24px));max-height:55dvh;box-sizing:border-box;overscroll-behavior:contain";}launch.setAttribute("aria-expanded","false");
  function closePanel(){panel.hidden=true;launch.setAttribute("aria-expanded","false")}
  function positionPanel(){if(inline||panel.hidden)return;const r=launch.getBoundingClientRect();panel.style.left=Math.max(12,Math.min(r.right-panel.offsetWidth,window.innerWidth-panel.offsetWidth-12))+"px";panel.style.top=Math.max(12,Math.min(r.bottom+8,window.innerHeight-panel.offsetHeight-12))+"px"}
  if(!inline){document.addEventListener("pointerdown",e=>{if(!panel.hidden&&!panel.contains(e.target)&&!launch.contains(e.target))closePanel()});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){closePanel();launch.focus()}});window.addEventListener("resize",positionPanel);window.addEventListener("scroll",closePanel,{passive:true});}
  let pending=false,queued=false;
  async function load(show=false){if(pending){queued=true;return}if(!host.isConnected||(!inline&&!window.currentJoyfulnestUser))return;pending=true;const owner=window.currentJoyfulnestUser?.id;try{const data=await request("/auth/notifications",{signal:globalThis.AbortSignal?.timeout?.(12000)});if(!host.isConnected||(!inline&&owner!==window.currentJoyfulnestUser?.id))return;if(!inline)window.dispatchEvent(new CustomEvent("jn-hub-inbox",{detail:data.items}));if(inline){launch.textContent="🔔"+(data.unread?" "+data.unread:"")}else{const unread=Math.max(0,Number(data.unread)||0);launch.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';launch.dataset.unread=unread?(unread>99?"99+":String(unread)):"";launch.setAttribute("aria-label",T("Notifications","အသိပေးချက်များ")+(unread?" ("+unread+")":""));}if(!show&&panel.hidden)return;list.replaceChildren();let invitations=[];if(!inline){try{invitations=(await request("/auth/invitation-inbox")).invitations||[]}catch(e){list.append(E("p","",e.message))}if(owner!==window.currentJoyfulnestUser?.id)return;for(const inv of invitations){const card=E("section","registration-form"),title=E("strong","",inv.familyName),details=E("p","",T("Invitation from ","ဖိတ်ခေါ်သူ — ")+inv.inviter+" · "+inv.role),expiry=E("small","",T("Expires: ","သက်တမ်းကုန်ဆုံးရက် — ")+new Date(inv.expiresAt).toLocaleDateString()),accept=E("button","submit-button",T("Accept","လက်ခံမည်")),decline=E("button","auth-secondary",T("Decline","ငြင်းပယ်မည်")),msg=E("p","form-message show");accept.type=decline.type="button";msg.setAttribute("role","status");card.append(title,details,expiry,accept,decline,msg);list.append(card);const act=async(action)=>{accept.disabled=decline.disabled=true;try{if(action==="accept"){const check=await request("/auth/invitation-inbox",{method:"POST",body:{id:inv.id,action:"inspect"}});if(check.recoveryRequired){openRecoveryReview(inv,check);msg.textContent=T("Your current family must be safely recovered before switching. No data has been changed.","မိသားစုနေရာ မပြောင်းမီ လက်ရှိအချက်အလက်များကို လုံခြုံစွာ သိမ်းဆည်းရန် လိုအပ်ပါသည်။ အချက်အလက်များ မပြောင်းလဲရသေးပါ။");return;}}await request("/auth/invitation-inbox",{method:"POST",body:{id:inv.id,action}});if(action==="accept"){location.reload();return}await load(true)}catch(e){msg.textContent=e.message}finally{accept.disabled=decline.disabled=false}};accept.onclick=()=>act("accept");decline.onclick=()=>act("decline");}}for(const n of data.items){const title=n.type==="family_post"?(n.familyName+" · "+n.actorName+" · "+T("New family post","မိသားစု ပို့စ်အသစ်")):n.type==="memory_upload"?(n.familyName+" · "+n.actorName+" · "+T("New memories in","အမှတ်တရအသစ်များ တင်ခဲ့သည် —")+" "+n.albumName):n.type==="memory_comment"?(n.familyName?n.familyName+" · ":"")+T("New memory comment","အမှတ်တရတွင် မှတ်ချက်အသစ်"):n.type==="join_request"?n.actorName+" · "+T("Family join request","မိသားစုဝင်ခွင့် တောင်းဆိုမှု"):n.type==="join_approved"?T("Your request was approved","ဝင်ခွင့် အတည်ပြုပြီးပါပြီ"):n.type==="join_declined"?T("Your request was declined","ဝင်ခွင့် တောင်းဆိုမှု ငြင်းပယ်ခံရပါသည်"):T("New notification","အသိပေးချက်အသစ်");const row=E("button","auth-secondary",(!n.read?"● ":"")+title);row.type="button";row.onclick=async()=>{try{if(!inline&&(n.type==="family_post"||n.type==="memory_upload"||n.actionRequired)){const opened=await window.JoyfulnestNotificationRouter?.open(n);if(!opened)return;closePanel();}await request("/auth/notifications",{method:"PATCH",body:{id:n.id,relatedIds:n.relatedIds}});await load(true)}catch(e){list.append(E("p","",e.message))}};list.append(row)}if(!data.items.length&&!invitations.length)list.append(E("p","",T("You're all caught up.","အသိပေးချက်အသစ် မရှိပါ။")))}catch(e){if(show)list.replaceChildren(E("p","",e.message))}finally{pending=false;positionPanel();if(queued){queued=false;load()}}}
  launch.onclick=()=>{if(!panel.hidden){closePanel();return}panel.hidden=false;launch.setAttribute("aria-expanded","true");positionPanel();load(true)};watchInbox(host,inline,load,panel);
 }
 async function waiting(invalid=false,initialData=null){
 if(dialog?.open)return;
 showLoginPage();
 const d=E("dialog","registration-dialog jn-waiting-lobby");dialog=d;
 const card=E("section","jn-lobby-card"),brand=E("img","jn-lobby-logo");brand.src="/assets/brand/joyfulnest-logo.png?v=20261207-2";brand.alt="Joyfulnest";
 const kicker=E("p","jn-lobby-kicker",T("YOUR FAMILY · YOUR SPACE","သင့်မိသားစု · သင့်အိမ်")),title=E("h2","",T("Waiting lobby","စောင့်ဆိုင်းခန်း")),status=E("div","jn-lobby-status"),dot=E("span","jn-lobby-dot"),state=E("span","",T("Checking status…","အခြေအနေ စစ်ဆေးနေသည်…"));status.append(dot,state);status.setAttribute("role","status");
 const family=E("strong","jn-lobby-family"),info=E("p","jn-lobby-info"),form=E("form","registration-form"),code=E("input"),join=E("button","submit-button",T("Join with invite code","ကုဒ်ဖြင့် ဝင်ရန်")),refresh=E("button","auth-secondary",T("Check approval","အတည်ပြုချက် စစ်ရန်")),logout=E("button","auth-secondary",T("Sign out","ထွက်ရန်")),msg=E("p","form-message show");msg.setAttribute("role","status");
 const steps=E("ol","jn-lobby-steps");for(const label of [T("Account created","အကောင့် ဖွင့်ပြီး"),T("Family invitation","မိသားစု ဖိတ်ကြားမှု"),T("Owner approval","Owner အတည်ပြုချက်")])steps.append(E("li","",label));
 code.placeholder=T("Invitation code","ဖိတ်ကြားကုဒ်");code.required=true;code.minLength=32;code.maxLength=32;code.value=inviteCode();code.setAttribute("aria-label",code.placeholder);join.type="submit";refresh.type=logout.type="button";form.append(code,join);form.hidden=true;
 const privacy=E("p","jn-lobby-privacy",T("Your family's private content stays protected until approval.","အတည်ပြုချက်မရမချင်း မိသားစု၏ ကိုယ်ရေးအချက်အလက်များကို ကြည့်နိုင်မည်မဟုတ်ပါ။"));
 card.append(brand,kicker,title,status,family,info,steps,form,refresh,logout,msg,privacy);d.append(card);d.setAttribute("aria-label",title.textContent);
 const setup=E("section","registration-form"),search=E("input"),find=E("button","auth-secondary",T("Find family","မိသားစု ရှာရန်")),results=E("div","registration-form"),create=E("button","auth-secondary",T("Create a new family","မိသားစုအိမ်အသစ် ဖန်တီးရန်")),cancel=E("button","auth-secondary",T("Cancel request","တောင်းဆိုမှု ပယ်ဖျက်ရန်"));search.placeholder=T("Family name or code","မိသားစုအမည် သို့မဟုတ် ကုဒ်");search.setAttribute("aria-label",search.placeholder);find.type=create.type=cancel.type="button";setup.append(search,find,results,create);cancel.hidden=true;card.append(setup,cancel);
 find.onclick=async()=>{find.disabled=true;try{const data=await request("/auth/family-setup/search?q="+encodeURIComponent(search.value.trim()));results.replaceChildren();for(const row of data.families){const item=E("div","registration-form"),btn=E("button","submit-button",T("Request to join","ဝင်ခွင့် တောင်းရန်"));btn.type="button";item.append(E("strong","",row.name),E("small","",row.code),btn);btn.onclick=async()=>{btn.disabled=true;try{show(await request("/auth/family-setup/join",{method:"POST",body:{code:row.code}}))}catch(e){msg.textContent=e.message;btn.disabled=false}};results.append(item)}if(!data.families.length)results.append(E("p","",T("No matching family","မိသားစု မတွေ့ပါ")))}catch(e){msg.textContent=e.message}finally{find.disabled=false}};
 create.onclick=()=>{const panel=E("div","registration-form"),warning=E("p","",T("If your family already has a space, search and join instead. You may have only one primary family.","မိသားစုအိမ် ရှိပြီးသားဆို ရှာဖွေဝင်ရောက်ပါ။ အဓိကမိသားစု တစ်ခုသာ ရှိနိုင်ပါသည်။")),label=E("label"),check=E("input"),name=E("input"),submit=E("button","submit-button",T("Confirm & create","အတည်ပြု၍ ဖန်တီးရန်")),back=E("button","auth-secondary",T("Back to search","ပြန်ရှာရန်"));check.type="checkbox";label.append(check,E("span","",T("My family has no existing space; I understand the one-primary-family rule.","မိသားစုအိမ် မရှိသေးပါ။ အဓိကမိသားစု တစ်ခုသာရှိနိုင်ကြောင်း နားလည်ပါသည်။")));name.placeholder=T("Family name","မိသားစုအမည်");name.setAttribute("aria-label",name.placeholder);submit.disabled=true;check.onchange=()=>submit.disabled=!check.checked;submit.type=back.type="button";back.onclick=()=>panel.remove();submit.onclick=async()=>{submit.disabled=true;try{show(await request("/auth/family-setup/create",{method:"POST",body:{familyName:name.value,confirmOneFamily:check.checked,confirmNewFamily:check.checked}}))}catch(e){msg.textContent=e.message;submit.disabled=false}};panel.append(warning,label,name,submit,back);results.replaceChildren(panel)};
 cancel.onclick=async()=>{cancel.disabled=true;try{show(await request("/auth/family-setup/cancel",{method:"POST"}))}catch(e){msg.textContent=e.message}finally{cancel.disabled=false}};
 let timer=0,busy=false,pending=false,expired=false;
 function stop(){clearTimeout(timer);timer=0;}
 function schedule(){stop();if(d.open&&pending&&!expired&&!document.hidden)timer=setTimeout(()=>check(true),30000);}
 function show(data){if(!d.open)return;if(data.authenticated){d.close();showDashboard(data.user);return;}
 pending=!!data.pendingFamily;family.textContent=data.pendingFamily||"";family.hidden=!pending;state.textContent=pending?T("Awaiting approval","အတည်ပြုချက် စောင့်ဆိုင်းနေသည်"):T("Invitation needed","ဖိတ်ကြားမှု လိုအပ်သည်");
 info.textContent=pending?T("Your family owner will review your request. You will enter automatically once approved.","မိသားစု Owner က စစ်ဆေးအတည်ပြုပေးပါမည်။ အတည်ပြုပြီးပါက အလိုအလျောက် ဝင်ရောက်နိုင်ပါမည်။"):T("Search for your family or create a new one.","မိသားစု ရှာဖွေပါ သို့မဟုတ် အသစ်ဖန်တီးပါ။");
 steps.children[0].className="done";steps.children[1].className=pending?"done":"current";steps.children[2].className=pending?"current":"";form.hidden=pending;setup.hidden=pending;cancel.hidden=!pending;title.textContent=pending?T("Waiting lobby","စောင့်ဆိုင်းခန်း"):T("Find your family","သင့်မိသားစု ရှာရန်");schedule();}
 async function check(auto=false){if(expired||busy||!d.open)return;busy=true;refresh.disabled=join.disabled=logout.disabled=true;stop();try{const data=await request("/auth/me");if(!data.authenticated&&!data.waiting){
 window.JoyfulnestAPI.expireSession();
 expired=true;state.textContent=T("Session expired","Session သက်တမ်းကုန်ပါပြီ");form.hidden=true;setup.hidden=true;cancel.hidden=true;msg.textContent=T("Sign out and sign in again.","ထွက်ပြီး ပြန်ဝင်ပါ။");return;}msg.textContent="";show(data)}catch(e){
 if(e.status===401){
  expired=true;
  stop();
  window.JoyfulnestAPI.expireSession();
 }else if(!auto)msg.textContent=e.message;
 }finally{busy=false;refresh.disabled=join.disabled=logout.disabled=false;schedule()}}
 function visibility(){if(document.hidden)stop();else if(pending)check(true);}
 d.addEventListener("cancel",e=>e.preventDefault());d.addEventListener("close",()=>{stop();document.removeEventListener("visibilitychange",visibility);if(dialog===d)dialog=null;d.remove()},{once:true});document.body.append(d);d.showModal();notificationInbox(card,true);document.addEventListener("visibilitychange",visibility);
 refresh.onclick=()=>check();form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;refresh.disabled=join.disabled=logout.disabled=true;stop();try{show(await request("/auth/waiting/join",{method:"POST",body:{code:code.value}}));msg.textContent=""}catch(e){msg.textContent=e.message}finally{busy=false;refresh.disabled=join.disabled=logout.disabled=false;schedule()}};
 logout.onclick=async()=>{if(busy)return;busy=true;stop();try{await request("/auth/waiting/logout",{method:"POST"});location.href="/"}catch(e){busy=false;msg.textContent=e.message;schedule()}};
 if(initialData)show(initialData);else await check();if(invalid)msg.textContent=T("Account saved, but the invitation code was invalid. Try again.","အကောင့် သိမ်းပြီးပါပြီ။ ဖိတ်ကြားကုဒ် မှားနေ၍ ပြန်ထည့်ပါ။");
}
 const settingsTabs=[["general","Family settings","မိသားစုဆက်တင်"],["members","Family members","မိသားစုဝင်များ"],["invitations","Add member","မိသားစုဝင် ထည့်ရန်"],["owner-review","Owner Review","ပိုင်ရှင် စစ်ဆေးရန်"]];
 function normalizeSettingsTab(tab,role){if(tab==="owner-review")return role==="owner"?tab:"general";if(role==="guest")return "general";return ["owner","family_admin"].includes(role)&&settingsTabs.some(x=>x[0]===tab)?tab:"general";}
 function selectSettingsTab(tab){const page=document.getElementById("familySettingsPage"),nav=document.getElementById("familySettingsTabs"),manage=["owner","family_admin"].includes(window.currentJoyfulnestUser?.role),guest=window.currentJoyfulnestUser?.role==="guest";tab=normalizeSettingsTab(tab,window.currentJoyfulnestUser?.role);page.dataset.settingsTab=tab;nav.replaceChildren();if(manage&&!guest)for(const [id,en,my] of settingsTabs){if(id==="owner-review"&&window.currentJoyfulnestUser?.role!=="owner")continue;const b=E("button","auth-secondary",T(en,my));b.type="button";if(id===tab)b.setAttribute("aria-current","page");b.onclick=()=>window.openFamilySettings(id);nav.append(b)}page.scrollTop=0;if(!guest)document.getElementById("jnInvitationPanel")?.selectTab?.(tab)}

let ownerReviewEpoch=0;
const ownerReviewPendingDecisions=new Map();
let ownerReviewPreview=null;

async function renderOwnerReview(tab){
 ownerReviewPreview?.close();
 ownerReviewPreview=null;
 const epoch=++ownerReviewEpoch;
 const page=document.getElementById("familySettingsPage");
 const grid=page?.querySelector(".family-settings-grid");
 const user=window.currentJoyfulnestUser;
 const ownerId=user?.id;
 const ownerFamilyId=user?.familyId;
 document.getElementById("jnOwnerReviewCard")?.remove();

 if(tab!=="owner-review"||user?.role!=="owner"||!grid)return;

 const card=E("section","family-setting-card");
 card.id="jnOwnerReviewCard";
 const heading=E("h3","",T("Owner Review","ပိုင်ရှင် စစ်ဆေးရန်"));
 const description=E("p","",T(
  "Review photos before they are shared with your family.",
  "မိသားစုနှင့် မျှဝေခြင်းမပြုမီ ဓာတ်ပုံများကို စစ်ဆေးပါ။"
 ));
 const refresh=E("button","auth-secondary",T("Refresh","ပြန်လည်ရယူရန်"));
 refresh.type="button";
 const status=E("p","",T("Loading reviews…","ရယူနေပါသည်…"));
 status.setAttribute("role","status");
 const list=E("div","");

 card.append(heading,description,refresh,status,list);
 grid.append(card);

 const active=()=>epoch===ownerReviewEpoch&&
  card.isConnected&&!page.hidden&&
  page.dataset.settingsTab==="owner-review"&&
  window.currentJoyfulnestUser?.role==="owner"&&
  window.currentJoyfulnestUser?.id===ownerId&&
  window.currentJoyfulnestUser?.familyId===ownerFamilyId;

 refresh.onclick=()=>{if(active())void renderOwnerReview("owner-review");};
 refresh.disabled=true;

 try{
  const {createOwnerReviewClient}=await import("./v8/owner-review-client.mjs");
  if(!active())return;
  const client=createOwnerReviewClient();
  const requests=await client.list();
  if(!active())return;

  if(!requests.every(r=>r&&
   typeof r.requestId==="string"&&
   r.familyId===user.familyId&&
   r.status==="pending"))
   throw Error("invalid-review-list");

  status.textContent=requests.length
   ?T("Pending reviews: ","စစ်ဆေးရန်: ")+requests.length
   :T("No pending reviews.","စစ်ဆေးရန် မရှိသေးပါ။");

  const {createOwnerReviewPreview}=await import(
   "./v8/owner-review-preview.mjs"
  );
  if(!active())return;

  const preview=createOwnerReviewPreview({
   client,
   active,
   translate:T,

   onDecision:async(requestId,decision,decisionId)=>{
    if(!active())
     throw Error("owner-review-session-changed");

    const expected=requests.find(
     r=>r.requestId===requestId
    );

    if(!expected||
       expected.familyId!==user.familyId||
       expected.status!=="pending")
     throw Error("owner-review-identity-mismatch");

    const key=JSON.stringify([
     ownerFamilyId,ownerId,requestId
    ]);

    const pending=ownerReviewPendingDecisions.get(key);

    if(pending&&pending.decision!==decision)
     throw Error("owner-review-unresolved-decision");

    if(!pending&&ownerReviewPendingDecisions.size>=500)
     throw Error("owner-review-recovery-capacity");

    const stableId=pending?.decisionId||decisionId;

    ownerReviewPendingDecisions.set(key,{
     decision,decisionId:stableId
    });

    let result;

    try{
     result=await client.decide(
      requestId,decision,stableId
     );
    }catch(error){
     if(!active())throw error;

     const current=await client.get(requestId);

     if(!active()||
        current.familyId!==ownerFamilyId||
        current.requestId!==requestId||
        current.status!==decision||
        current.decisionId!==stableId)
      throw error;

     result={request:current,reused:true};
    }

    if(!active())
     throw Error("owner-review-session-changed");

    if(result.request.familyId!==user.familyId||
       result.request.requestId!==expected.requestId||
       result.request.status!==decision||
       result.request.decisionId!==stableId)
     throw Error("owner-review-decision-mismatch");

    ownerReviewPendingDecisions.delete(key);

    void renderOwnerReview("owner-review");

    return {confirmed:true};
   }
  });

  ownerReviewPreview=preview;

  const hasPaused=typeof window.JoyfulnestHasPausedUpload==="function"&&window.JoyfulnestHasPausedUpload();
  if(hasPaused&&typeof window.JoyfulnestReturnToPendingUpload==="function"){
   const back=E("button","jn-owner-review-return",
    T("Return to upload & publish","ဓာတ်ပုံတင်ရန် ပြန်သွားမည်"));
   back.type="button";
   back.onclick=()=>{if(active())window.JoyfulnestReturnToPendingUpload();};
   list.append(back);
  }

  for(let idx=0;idx<requests.length;idx++){
   const review=requests[idx];
   const item=E("div","family-setting-card jn-owner-review-item");
   const title=E("strong","",T(
    "Photo awaiting review",
    "စစ်ဆေးရန် စောင့်ဆိုင်းနေသော ဓာတ်ပုံ"
   ));
   const destination=E("p","",
    review.destination==="living-room"
     ?T("Living Room","ဧည့်ခန်း")
     :T("Family memories","မိသားစုအမှတ်တရများ")
   );
   const previewButton=E("button","jn-owner-review-btn",
    T("Preview","ကြိုတင်ကြည့်ရန်"));
   previewButton.type="button";
   previewButton.onclick=()=>{
    if(active())void preview.open(review.requestId);
   };
   item.append(title,destination);
   if(requests.length>1){
    item.append(E("small","",(idx+1)+" / "+requests.length));
   }
   item.append(previewButton);
   list.append(item);
  }

  // Non-blocking legacy album upload review queue (for Standard Families / legacy uploads).
  try{
   const legacyRes=await fetch("/api/memories/moderation",{credentials:"same-origin",cache:"no-store"});
   if(legacyRes.ok&&active()){
    const legacyData=await legacyRes.json().catch(()=>({}));
    const legacyItems=Array.isArray(legacyData.items)?legacyData.items:[];
    if(legacyItems.length>0&&active()){
     const section=E("div","jn-legacy-owner-review-section");
     section.append(E("h4","",T("Album uploads awaiting review","အယ်လ်ဘမ် ဓာတ်ပုံ စစ်ဆေးရန်")));
     const legacyStatus=E("p","",T("Pending album items: ","စစ်ဆေးရန် အယ်လ်ဘမ်ပုံ: ")+legacyItems.length);
     legacyStatus.setAttribute("role","status");
     section.append(legacyStatus);
     for(const legacy of legacyItems){
      const row=E("div","family-setting-card jn-owner-review-item");
      const name=E("strong","",legacy.caption||legacy.fileName||T("Uploaded memory","တင်ထားသော အမှတ်တရ"));
      const actions=E("div","jn-legacy-review-actions");
      if(legacy.mediaType==="image"){
       const thumb=E("img","jn-legacy-review-thumb");
       thumb.src="/api/memories/"+encodeURIComponent(legacy.id)+"/thumbnail";
       thumb.alt=legacy.caption||legacy.fileName||"";
       thumb.loading="lazy";
       thumb.onerror=()=>{thumb.hidden=true;};
       row.append(thumb);
      }
      const decideLegacy=async(decision,btnA,btnB)=>{
       if(!active())return;
       btnA.disabled=true;btnB.disabled=true;
       try{
        const resp=await fetch("/api/memories/"+encodeURIComponent(legacy.id)+"/review",{
         method:"PATCH",credentials:"same-origin",
         headers:{"Content-Type":"application/json"},
         body:JSON.stringify({decision})
        });
        if(!resp.ok)throw Error("review-failed");
        if(active()){
         if(typeof window.loadApprovedMemories==="function")void window.loadApprovedMemories();
         void renderOwnerReview("owner-review");
        }
       }catch{
        if(active()){
         legacyStatus.textContent=T("Could not save review decision. Please retry.","စစ်ဆေးမှု ရလဒ် သိမ်း၍မရပါ။ ပြန်စမ်းပါ။");
         btnA.disabled=false;btnB.disabled=false;
        }
       }
      };
      const approveBtn=E("button","jn-legacy-review-approve",T("Approve","ခွင့်ပြုရန်"));
      approveBtn.type="button";
      const rejectBtn=E("button","jn-owner-review-btn",T("Reject","ငြင်းပယ်ရန်"));
      rejectBtn.type="button";
      approveBtn.onclick=()=>void decideLegacy("approved",approveBtn,rejectBtn);
      rejectBtn.onclick=()=>void decideLegacy("rejected",approveBtn,rejectBtn);
      actions.append(approveBtn,rejectBtn);
      row.append(name,actions);
      section.append(row);
     }
     list.append(section);
    }
   }
  }catch{}
 }catch{
  if(active())status.textContent=T(
   "Owner Review is unavailable. Please retry.",
   "စစ်ဆေးရန်စာရင်း ရယူ၍မရပါ။ ပြန်စမ်းပါ။"
  );
 }finally{
  if(active())refresh.disabled=false;
 }
}

window.JoyfulnestRegistration={
 waiting,
 normalizeSettingsTab,
 selectSettingsTab(tab){
  selectSettingsTab(tab);
  const page=document.getElementById("familySettingsPage");
  void renderOwnerReview(page?.dataset.settingsTab);
 }
};

 // Fixed version 6-L QR, byte mode; generated entirely on this device.
 function inviteQR(value){
  const bytes=new TextEncoder().encode(value);if(bytes.length>134)return null;
  const bits=[];const put=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1)};put(4,4);put(bytes.length,8);for(const b of bytes)put(b,8);put(0,Math.min(4,1088-bits.length));while(bits.length%8)bits.push(0);
  const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((n,b)=>n*2+b,0));for(let i=0;data.length<136;i++)data.push(i%2?17:236);
  const mul=(a,b)=>{let n=0;while(b){if(b&1)n^=a;b>>>=1;a<<=1;if(a&256)a^=285}return n};
  let poly=[1],root=1;for(let i=0;i<18;i++){const p=Array(poly.length+1).fill(0);poly.forEach((x,j)=>{p[j]^=x;p[j+1]^=mul(x,root)});poly=p;root=mul(root,2)}
  const blocks=[data.slice(0,68),data.slice(68)],ecc=blocks.map(block=>{const rem=Array(18).fill(0);for(const b of block){const factor=b^rem.shift();rem.push(0);for(let j=0;j<18;j++)rem[j]^=mul(poly[j+1],factor)}return rem});
  const words=[];for(let i=0;i<68;i++)for(const b of blocks)words.push(b[i]);for(let i=0;i<18;i++)for(const b of ecc)words.push(b[i]);
  const n=41,m=Array.from({length:n},()=>Array(n).fill(null)),set=(x,y,v)=>{if(x>=0&&y>=0&&x<n&&y<n)m[y][x]=!!v};
  for(const [cx,cy] of [[3,3],[37,3],[3,37]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4)}
  for(let i=8;i<n-8;i++){set(i,6,i%2===0);set(6,i,i%2===0)}
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(34+x,34+y,Math.max(Math.abs(x),Math.abs(y))!==1);
  const f=0x77c4;for(let i=0;i<=5;i++)set(8,i,(f>>i)&1);set(8,7,(f>>6)&1);set(8,8,(f>>7)&1);set(7,8,(f>>8)&1);for(let i=9;i<15;i++)set(14-i,8,(f>>i)&1);for(let i=0;i<8;i++)set(n-1-i,8,(f>>i)&1);for(let i=8;i<15;i++)set(8,n-15+i,(f>>i)&1);set(8,n-8,1);
  let bit=0,up=true;for(let right=n-1;right>=1;right-=2){if(right===6)right--;for(let j=0;j<n;j++){const y=up?n-1-j:j;for(let x=right;x>=right-1;x--){if(m[y][x]!==null)continue;const b=bit<words.length*8?(words[bit>>3]>>(7-(bit&7)))&1:0;set(x,y,b^((x+y)%2===0?1:0));bit++}}up=!up}
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 49 49");svg.setAttribute("class","invite-qr");svg.setAttribute("role","img");svg.setAttribute("aria-label","Invitation QR code");svg.setAttribute("shape-rendering","crispEdges");const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("fill","#000");path.setAttribute("d",m.flatMap((row,y)=>row.map((v,x)=>v?"M"+(x+4)+" "+(y+4)+"h1v1h-1z":"")).join(""));svg.append(path);return svg;
 }
 async function invitationPanel(){
 const host=document.getElementById("familySettingsPage"),actor=window.currentJoyfulnestUser;if(!host||host.hidden||!["owner","family_admin"].includes(actor?.role)||document.getElementById("jnInvitationPanel"))return;
 const panel=E("section","family-setting-card registration-form");panel.id="jnInvitationPanel";panel.style.gridColumn="1/-1";
 const title=E("h2","",T("Family management","မိသားစုဝင် စီမံခန့်ခွဲရန်")),tabs=E("div","space-photo-actions"),members=E("div","registration-form"),invitations=E("div","registration-form"),permissions=E("div","registration-form"),msg=E("p","form-message show");msg.setAttribute("role","status");
 const button=(label,fn)=>{const b=E("button","auth-secondary",label);b.type="button";b.onclick=fn;return b};
 const roleNames={owner:"Owner",family_admin:"Admin",parent:"Adult",child:"Child",guest:"Guest"};
 const allowed=actor.role==="owner"?["family_admin","parent","child","guest"]:["parent","child","guest"];
 const selectRole=(value="parent")=>{const s=E("select");s.setAttribute("aria-label",T("Account role","လုပ်ပိုင်ခွင့်"));for(const v of allowed){const o=E("option","",roleNames[v]);o.value=v;s.append(o)}s.value=value;return s};
 const tree=E("div","family-tree"),permissionList=E("div","registration-form");const drafts=new Map();let saving=false;panel.hasChanges=()=>[...drafts.values()].some(d=>d.dirty());panel.isSaving=()=>saving;const sections=[members,invitations,permissions];panel.selectTab=tab=>{const n=["members","invitations","permissions"].indexOf(tab);sections.forEach((s,k)=>s.hidden=k!==n);};panel.append(title,msg,members,invitations,permissions);(host.querySelector(".family-settings-grid")||host).prepend(panel);panel.selectTab(host.dataset.settingsTab||"general");
 const form=E("form","registration-form"),email=E("input"),role=selectRole(),create=E("button","submit-button",T("Create invitation","ဖိတ်ကြားမှု ဖန်တီးရန်")),share=E("div","registration-form"),list=E("div","registration-form"),pending=E("div","registration-form");email.type="email";email.required=true;email.placeholder=T("Member email","မိသားစုဝင် အီးမေးလ်");create.type="submit";form.append(email,role,create);const searchEmail=E("button","auth-secondary",T("Find account","အကောင့် ရှာရန်")),searchStatus=E("p","form-message show");searchEmail.type="button";searchStatus.setAttribute("role","status");form.insertBefore(searchEmail,role);form.insertBefore(searchStatus,role);email.addEventListener("input",()=>{searchStatus.textContent="";create.disabled=false});searchEmail.onclick=async()=>{if(!email.reportValidity())return;const value=email.value.trim().toLowerCase();searchEmail.disabled=true;try{const result=await request("/auth/invitation-search",{method:"POST",body:{email:value}});if(email.value.trim().toLowerCase()!==value)return;searchStatus.textContent=result.alreadyMember?T("Already a family member.","မိသားစုဝင် ဖြစ်ပြီးသားပါ။"):result.pendingInvitation?T("An active invitation already exists.","ဖိတ်ကြားမှု ရှိပြီးသားပါ။"):result.registered?result.account.displayName+" · "+T("In-app invitation","အကောင့်တွင်း ဖိတ်ကြားမည်"):T("New account · Email invitation","အကောင့်အသစ် · အီးမေးလ်ဖြင့် ဖိတ်ကြားမည်");create.disabled=result.alreadyMember||result.pendingInvitation}catch(e){searchStatus.textContent=e.message}finally{searchEmail.disabled=false}};invitations.append(form,share,E("h3","",T("Pending approvals","အတည်ပြုရန် စောင့်ဆိုင်းနေသူများ")),pending,E("h3","",T("Invitation history","ဖိတ်ကြားမှု မှတ်တမ်း")),list);
 const managed=E("div","registration-form"),mode=E("div","space-photo-actions"),managedList=E("div","registration-form"),managedForm=E("form","registration-form"),managedStatus=E("p","form-message show");
 managedStatus.setAttribute("role","status");
 const field=(label,type="text")=>{const l=E("label","",label),v=E("input");v.type=type;l.append(v);managedForm.append(l);return v};
 const name=field(T("Display name","အမည်")),birth=field(T("Birth date (optional)","မွေးသက္ကရာဇ် (မဖြည့်လည်းရသည်)"),"date");
 name.required=true;name.maxLength=120;birth.max=new Date().toISOString().slice(0,10);
 const dropdown=(label,choices)=>{const l=E("label","",label),v=E("select");v.required=true;for(const [k,title] of choices){const o=E("option","",title);o.value=k;v.append(o)}l.append(v);managedForm.append(l);return v};
 const gender=dropdown(T("Gender","ကျား/မ"),[["",T("Not specified","မသတ်မှတ်ရသေး")],["female",T("Female","မ")],["male",T("Male","ကျား")],["nonbinary","Nonbinary"],["self_described",T("Self-described","ကိုယ်တိုင်သတ်မှတ်")],["prefer_not_to_say",T("Prefer not to say","မဖော်ပြလိုပါ")]]);gender.required=false;
 const related=dropdown(T("Related to","မည်သူနှင့် တော်စပ်သလဲ"),[]);
 const relation=dropdown(T("Relationship to selected person","ရွေးချယ်ထားသူနှင့် တော်စပ်ပုံ"),[["",T("Select relationship","တော်စပ်ပုံ ရွေးပါ")],...[[ "parent","Parent","မိဘ"],["child","Child","သားသမီး"],["spouse","Spouse","အိမ်ထောင်ဖက်"],["sibling","Sibling","မောင်နှမ"],["grandparent","Grandparent","အဘိုးအဘွား"],["grandchild","Grandchild","မြေး"],["aunt_uncle","Aunt / Uncle","ဦးလေး / အဒေါ်"],["niece_nephew","Niece / Nephew","တူ / တူမ"],["cousin","Cousin","တစ်ဝမ်းကွဲ"],["in_law","In-law","အိမ်ထောင်ဘက် ဆွေမျိုး"],["other","Other","အခြား"]].map(([k,en,my])=>[k,T(en,my)])]);
 const secondParent=dropdown(T("Additional parent (optional)","ဒုတိယမိဘ (ရွေးချယ်နိုင်သည်)"),[]);secondParent.required=false;let managedPeople=[],managedEdges=[];function updateSecondParent(){const prev=secondParent.value;secondParent.replaceChildren();const empty=E("option","",T("No additional parent","ဒုတိယမိဘ မရွေးပါ"));empty.value="";secondParent.append(empty);const spouses=new Set(managedEdges.filter(e=>e.relation==="spouse"&&(e.person_id===related.value||e.related_person_id===related.value)).map(e=>e.person_id===related.value?e.related_person_id:e.person_id));for(const p of managedPeople.filter(p=>p.id!==related.value).sort((a,b)=>Number(spouses.has(b.id))-Number(spouses.has(a.id)))){const o=E("option","",p.display_name+(spouses.has(p.id)?T(" · Suggested"," · အကြံပြု"):""));o.value=p.id;secondParent.append(o)}secondParent.value=prev===related.value?"":prev;secondParent.parentElement.hidden=relation.value!=="child";}related.addEventListener("change",updateSecondParent);relation.addEventListener("change",updateSecondParent);updateSecondParent();
 const bio=E("textarea");bio.maxLength=2000;const bioLabel=E("label","",T("Biography (optional)","ကိုယ်ရေးအကျဉ်း"));bioLabel.append(bio);managedForm.append(bioLabel);
 const savePerson=E("button","submit-button",T("Create Member","မိသားစုဝင် ဖန်တီးရန်"));savePerson.type="submit";managedForm.append(savePerson,managedStatus);
 const claimSelect=E("select"),claimLabel=E("label","",T("Family profile (optional)","မိသားစုဝင် Profile (ရွေးချယ်နိုင်သည်)"));claimLabel.append(claimSelect);form.insertBefore(claimLabel,create);
 const inviteProfile=E("div","registration-form jn-invite-profile"),inviteName=E("input"),inviteRelated=E("select"),inviteRelation=relation.cloneNode(true),inviteParent=E("select");
 inviteProfile.hidden=true;inviteName.maxLength=120;inviteName.autocomplete="off";
 const inviteField=(text,input)=>{const label=E("label","",text);label.append(input);inviteProfile.append(label);return label};
 inviteField(T("Name","အမည်"),inviteName);inviteField(T("Related to","မည်သူနှင့် တော်စပ်သလဲ"),inviteRelated);inviteField(T("Relationship","တော်စပ်ပုံ"),inviteRelation);const inviteParentField=inviteField(T("Additional parent (optional)","ဒုတိယမိဘ (ရွေးချယ်နိုင်သည်)"),inviteParent);
 inviteProfile.append(E("p","family-setting-help",T("Creates a managed family profile now. When the invitation is accepted and approved, the account is linked to it. Revoking the invitation retains the profile.","ယခု မိသားစုဝင် Profile ဖန်တီးမည်။ ဖိတ်ကြားမှု လက်ခံပြီး အတည်ပြုလျှင် အကောင့်ချိတ်မည်။ ဖိတ်ကြားမှု ဖျက်သိမ်းလျှင် Profile မပျက်ပါ။")));form.insertBefore(inviteProfile,create);
 const inviteOption=(root,value,label)=>{const o=E("option","",label);o.value=value;root.append(o)};
 function syncInviteParent(){const prev=inviteParent.value;inviteParent.replaceChildren();inviteOption(inviteParent,"",T("No additional parent","ဒုတိယမိဘ မရွေးပါ"));const spouses=new Set(managedEdges.filter(e=>e.relation==="spouse"&&(e.person_id===inviteRelated.value||e.related_person_id===inviteRelated.value)).map(e=>e.person_id===inviteRelated.value?e.related_person_id:e.person_id));for(const p of managedPeople.filter(p=>p.id!==inviteRelated.value).sort((a,b)=>Number(spouses.has(b.id))-Number(spouses.has(a.id))))inviteOption(inviteParent,p.id,p.display_name+(spouses.has(p.id)?T(" · Suggested"," · အကြံပြု"):""));inviteParent.value=prev===inviteRelated.value?"":prev;inviteParentField.hidden=inviteRelation.value!=="child";}
 function syncInviteProfile(){const active=claimSelect.value==="__new_profile__";inviteProfile.hidden=!active;inviteName.required=inviteRelated.required=inviteRelation.required=active;syncInviteParent();}
 claimSelect.addEventListener("change",syncInviteProfile);inviteRelated.addEventListener("change",syncInviteParent);inviteRelation.addEventListener("change",syncInviteParent);
 const inviteMode=button(T("Invite Member","အကောင့်ရှိသူကို ဖိတ်ကြားရန်"),()=>{form.hidden=false;managed.hidden=true;loadManaged()}),createMode=button(T("Create Member","အကောင့်မရှိသူကို ထည့်ရန်"),()=>{form.hidden=true;managed.hidden=false;loadManaged()});
 mode.append(inviteMode,createMode);managed.append(managedForm,managedList);managed.hidden=true;
 async function loadManaged(){try{const d=await request("/family/persons");managedPeople=d.people||[];managedEdges=d.relationships||[];const old=related.value,oldClaim=claimSelect.value;claimSelect.replaceChildren();const noClaim=E('option','',T('New member','မိသားစုဝင် အသစ်'));noClaim.value='';claimSelect.append(noClaim);inviteOption(claimSelect,"__new_profile__",T("Create profile with relationship","တော်စပ်ပုံနှင့် Profile အသစ်ဖန်တီးရန်"));for(const p of d.people.filter(p=>!p.user_id)){const o=E('option','',p.display_name);o.value=p.id;claimSelect.append(o)}claimSelect.value=oldClaim;const existingInviteRelated=inviteRelated.value;inviteRelated.replaceChildren();inviteOption(inviteRelated,"",T("Select family member","မိသားစုဝင် ရွေးပါ"));for(const p of d.people)inviteOption(inviteRelated,p.id,p.display_name);inviteRelated.value=existingInviteRelated||d.people.find(p=>p.user_id===actor.id)?.id||"";syncInviteProfile();related.replaceChildren();const empty=E("option","",T("Select member","မိသားစုဝင် ရွေးပါ"));empty.value="";related.append(empty);for(const p of d.people){const o=E("option","",p.display_name);o.value=p.id;related.append(o)}related.value=old||"";updateSecondParent();managedList.replaceChildren(E("h3","",T("Managed profiles","အကောင့်မရှိသော မိသားစုဝင်များ")));for(const p of d.people.filter(p=>!p.user_id)){const card=E("div","family-setting-card");card.append(E("strong","",p.display_name),E("p","",p.biography||T("No account linked","အကောင့် မချိတ်ရသေးပါ")));managedList.append(card)}managedStatus.textContent=""}catch(e){managedStatus.textContent=e.message}}
 managedForm.onsubmit=async e=>{e.preventDefault();if(savePerson.disabled)return;savePerson.disabled=true;try{await request("/family/persons",{method:"POST",body:{displayName:name.value,birthDate:birth.value,gender:gender.value,relatedPersonId:related.value,relation:relation.value,otherParentId:relation.value==="child"?secondParent.value:"",biography:bio.value}});managedForm.reset();updateSecondParent();await loadManaged();managedStatus.textContent=T("Member created.","မိသားစုဝင် ဖန်တီးပြီးပါပြီ။")}catch(e){managedStatus.textContent=e.message}finally{savePerson.disabled=false}};
 invitations.prepend(mode);form.after(managed);
 permissions.append(E("h3","",T("Role permissions","Role လုပ်ပိုင်ခွင့်များ")),E("p","","Owner · manages all family roles and invitations. Admin · manages adults, children and guests. Adult / Child · private family access according to room rules. Guest · directory, post publishing, and access to shared content."),E("p","",T("Only the owner can appoint or manage administrators.","Owner သာ Admin ခန့်အပ်ပြီး စီမံနိုင်ပါသည်။")));
 permissions.append(permissionList);const guestSettings=E("p","",T("Guests can publish posts and view and interact with shared content by default. Manage visibility on each post or album.","Guest များသည် သီးခြားခွင့်ပြုချက်မလိုဘဲ ပို့စ်တင်နိုင်ပြီး မျှဝေထားသော အကြောင်းအရာများကို ကြည့်ရှုတုံ့ပြန်နိုင်သည်။ Post သို့မဟုတ် Album တွင် မျှဝေမှု သတ်မှတ်ပါ။"));permissions.append(guestSettings);
 const ownership=E("section","family-setting-card");const ownershipDetails=E("details","jn-member-details");ownershipDetails.append(E("summary","",T("Ownership","မိသားစု ပိုင်ဆိုင်မှု")),ownership);members.append(ownershipDetails);
 async function loadOwnership(){ownership.replaceChildren(E("h3","",T("Family ownership","မိသားစု ပိုင်ဆိုင်မှု")));try{const data=await request("/auth/ownership-request");if(actor.role==="family_admin"){const requested=data.requests.length>0;const action=button(requested?T("Request sent","တောင်းဆိုပြီးပါပြီ"):T("Request ownership","ပိုင်ဆိုင်မှု လွှဲပြောင်းရန် တောင်းဆိုပါ"),async()=>{action.disabled=true;try{await request("/auth/ownership-request",{method:"POST",body:{}});await loadOwnership()}catch(e){msg.textContent=e.message;action.disabled=false}});action.disabled=requested;ownership.append(E("p","",T("Ask the current owner to review an ownership transfer. Your role will not change automatically.","လက်ရှိ Owner ထံ ပိုင်ဆိုင်မှုလွှဲပြောင်းရန် တောင်းဆိုနိုင်သည်။ Role အလိုအလျောက် ပြောင်းမည်မဟုတ်ပါ။")),action)}else{for(const r of data.requests)ownership.append(E("p","",r.name+" · "+T("Requested ownership","ပိုင်ဆိုင်မှု တောင်းဆိုထားသည်")));if(!data.requests.length)ownership.append(E("p","",T("No ownership requests","ပိုင်ဆိုင်မှု တောင်းဆိုထားသူမရှိပါ")))} }catch(e){ownership.append(E("p","",e.message))}}

 function renderTree(rows,profiles,relations){tree.replaceChildren(E("h3","",T("Family relationships","မိသားစု တော်စပ်ပုံ")),E("p","",T("Manage confirmed relationships below. View the visual Family Tree on Family Home.","အောက်တွင် မိသားစုတော်စပ်ပုံကို စီမံပါ။ မိသားစုအိမ်တွင် မျိုးဆက်ပုံကို ကြည့်နိုင်ပါသည်။")));if(!relations)tree.append(E("p","",T("Relationships unavailable. Try reopening this tab.","တော်စပ်ပုံ ရယူ၍မရပါ။ ပြန်ဖွင့်ကြည့်ပါ။")));}
 function dirtySave(card,key,label,baseline,read,write,controls,body){
  baseline=JSON.stringify(baseline);const prior=drafts.get(key),draft=prior?.dirty()?prior.read():null;if(draft!==null)write(draft);
  const b=button(label,async()=>{if(saving||!entry.dirty())return;const value=read();await mutate("/auth/members",body(value),key)});const reset=button(T("Reset","ပြန်ထားရန်"),()=>{write(JSON.parse(baseline));sync()});
  const entry={connected:()=>b.isConnected,read,dirty:()=>JSON.stringify(read())!==baseline,sync:()=>sync()};function sync(){const changed=entry.dirty();b.disabled=saving||!changed;reset.disabled=saving||!changed;b.classList.toggle("is-dirty",changed);for(const c of controls)c.disabled=saving}
  for(const c of controls){c.addEventListener("input",sync);c.addEventListener("change",sync)}drafts.set(key,entry);card.append(b,reset);sync();
 }
 function renderPermissions(rows){permissionList.replaceChildren();if(actor.role!=="owner"){permissionList.append(E("p","",T("Only the owner may change individual permissions.","Owner သာ တစ်ဦးချင်း လုပ်ပိုင်ခွင့် ပြင်နိုင်ပါသည်။")));return}const features=[["calendarWrite","Edit calendar events","ပြက္ခဒိန် ပြင်ရန်"],["kitchenWrite","Edit meals and groceries","စားသောက်ရေး ပြင်ရန်"],["hubPost","Create or modify family posts","မိသားစု Post ပြင်ရန်"],["memoryUpload","Upload memories","အမှတ်တရပုံ တင်ရန်"]];for(const row of rows.filter(r=>r.status==="active"&&["parent","child"].includes(r.role))){const card=E("div","family-setting-card registration-form");card.append(E("strong","",row.name));const checks=features.map(([id,en,my])=>{const box=E("input");box.type="checkbox";box.checked=!row.restrictions?.includes(id);const label=E("label","registration-consent");label.append(box,E("span","",T(en,my)));card.append(label);return [id,box]});dirtySave(card,row.id+":permissions",T("Save permissions","လုပ်ပိုင်ခွင့် သိမ်းရန်"),checks.filter(x=>!x[1].checked).map(x=>x[0]),()=>checks.filter(x=>!x[1].checked).map(x=>x[0]),v=>checks.forEach(([id,c])=>c.checked=!v.includes(id)),checks.map(x=>x[1]),v=>({id:row.id,restrictions:v}));permissionList.append(card)}}
 function showCode(data,recipient){const url=new URL("/",location.origin);url.hash="invite="+data.code;const input=E("input");input.readOnly=true;input.value=url.href;const code=E("input");code.readOnly=true;code.value=data.code;share.replaceChildren(E("p","",T("Single-use invitation · 7 days · owner/admin approval","တစ်ကြိမ်သုံး ဖိတ်ကြားမှု · ၇ ရက် · အတည်ပြုချက်လိုအပ်")),input,code,button(T("Copy link","လင့်ခ်ကူးရန်"),async()=>{try{await navigator.clipboard.writeText(url.href);msg.textContent=T("Copied","ကူးပြီးပါပြီ")}catch{input.select()}}),button(T("Copy code","ကုဒ်ကူးရန်"),async()=>{try{await navigator.clipboard.writeText(data.code);msg.textContent=T("Copied","ကူးပြီးပါပြီ")}catch{code.select()}}));const mail=E("a","auth-secondary",T("Open email draft","အီးမေးလ် မူကြမ်းဖွင့်ရန်"));mail.href="mailto:"+encodeURIComponent(recipient)+"?subject="+encodeURIComponent("Join our Joyfulnest family")+"&body="+encodeURIComponent("You are invited to our family space: "+url.href+"\nInvitation code: "+data.code);share.append(mail);const qr=inviteQR(url.href);if(qr)share.append(qr,E("small","",T("Scan to join · Never share publicly","Scan ဖတ်၍ ဝင်ရန် · အများသို့ မမျှဝေပါနှင့်")));}
 async function mutate(path,body,draftKey){if(saving)return;saving=true;for(const d of drafts.values())d.sync();msg.textContent=T("Saving…","သိမ်းဆည်းနေသည်…");try{await request(path,{method:"PATCH",body});if(draftKey)drafts.delete(draftKey);msg.textContent=T("Saved successfully.","အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ။");window.JoyfulnestSettingsNotice?.(msg.textContent);await reload()}catch(e){msg.textContent=e.message;window.JoyfulnestSettingsNotice?.(e.message,"error")}finally{saving=false;inviteState();for(const d of drafts.values())d.sync()}}
 async function reload(){try{const [m,d,profiles]=await Promise.all([request("/auth/members"),request("/auth/invitations"),window.JoyfulnestAPI.listFamilyMembers()]);members.replaceChildren();pending.replaceChildren();list.replaceChildren();const relations=await request("/family/relations").catch(()=>null),relationByUser=new Map((relations?.people||[]).map(p=>[p.userId,p]));const map=new Map(profiles.map(p=>[p.id,p]));renderTree(m.members,map,relations);members.append(tree,ownershipDetails);await loadOwnership();for(const row of m.members){const card=E("div","family-setting-card registration-form"),head=E("div","family-profile-preview"),avatar=E("div","family-profile-placeholder"),copy=E("div");window.JoyfulnestSpace?.media(avatar,map.get(row.userId)?.profilePhoto,row.name.charAt(0));copy.append(E("strong","",row.name),E("p","",roleNames[row.role]+" · "+row.status),E("small","",row.email));head.append(avatar,copy);card.append(head);if(row.status==="active")card.append(button(T("View biography","ဘဝအကြောင်း ကြည့်ရန်"),()=>window.JoyfulnestBiography?.open(row.userId)));if(row.status==="active"&&row.role!=="guest"&&row.userId!==actor.id&&relations){const person=relationByUser.get(row.userId);if(person){
 const parentIds=(relations.edges||[]).filter(e=>e.relation==="parent"&&e.related_person_id===person.id).map(e=>e.person_id);
 const parents=parentIds.map(id=>relations.people.find(p=>p.id===id)).filter(Boolean);
 const group=E("div","registration-form jn-relationship-editor"),summary=E("div","registration-form"),edit=E("button","auth-secondary",T("Edit relationship","တော်စပ်ပုံ ပြင်ရန်"));edit.type="button";
 const title=person.customLabel||person.defaultLabel?.[document.documentElement.lang==="my"?"my":"en"]||person.relation||T("Relationship not set","တော်စပ်ပုံ မသတ်မှတ်ရသေးပါ");summary.append(E("strong","",title));
 const parentName=p=>p.gender==="male"?T("Father","ဖေဖေ"):p.gender==="female"?T("Mother","မေမေ"):T("Parent","မိဘ");
 for(const p of parents)summary.append(E("p","",parentName(p)+" · "+p.displayName));
 summary.append(edit);group.append(summary);card.append(group);
 const editor=E("div","registration-form");editor.hidden=true;group.append(editor);edit.onclick=()=>{summary.hidden=true;editor.hidden=false};
 const cancel=E("button","auth-secondary",T("Cancel","ပယ်ဖျက်ရန်"));cancel.type="button";cancel.onclick=()=>{editor.hidden=true;summary.hidden=false};
 if(allowed.includes(row.role)&&(person.relation==="child"||parents.length||row.role==="child")){
 const known=parents.length<=2&&parents.every(p=>["male","female"].includes(p.gender))&&new Set(parents.map(p=>p.gender)).size===parents.length;
 const choices=[0,1].map(i=>{const label=E("label","registration-form"),select=E("select");label.append(E("span","",known?(i===0?T("Father","ဖေဖေ"):T("Mother","မေမေ")):T("Parent "+(i+1),"မိဘ "+(i+1))),select);const empty=E("option","",T("Not specified","မသတ်မှတ်ရသေးပါ"));empty.value="";select.append(empty);for(const q of relations.people.filter(p=>p.id!==person.id&&(!known||!["male","female"].includes(p.gender)||p.gender===(i===0?"male":"female")))){const o=E("option","",q.displayName);o.value=q.id;select.append(o)}select.value=(known?parents.find(p=>p.gender===(i===0?"male":"female")):parents[i])?.id||"";editor.append(label);return select});
 const status=E("small",""),save=E("button","auth-secondary",T("Save parents","မိဘများ သိမ်းရန်"));save.type="button";
 const sync=()=>{save.disabled=parents.length>2||Boolean(choices[0].value&&choices[0].value===choices[1].value)};choices.forEach(q=>q.onchange=sync);sync();save.onclick=async()=>{save.disabled=true;try{await request("/family/relations",{method:"PATCH",body:{personId:person.id,parentIds:choices.map(q=>q.value).filter(Boolean)}});window.JoyfulnestSettingsNotice?.(T("Saved","သိမ်းပြီးပါပြီ"));await reload()}catch(e){status.textContent=e.message;sync()}};editor.append(save,cancel,status);
 }else{
 const field=E("label","registration-form"),choice=E("select"),status=E("small",""),save=E("button","auth-secondary",T("Save relationship","တော်စပ်ပုံ သိမ်းရန်"));field.append(E("span","",T("Relationship to me","မိမိနှင့် တော်စပ်ပုံ")),choice);const options=[["",T("Select relationship","တော်စပ်ပုံ ရွေးပါ")],["parent",T("Parent","မိဘ")],["child",T("Child","သားသမီး")],["spouse",T("Spouse","အိမ်ထောင်ဖက်")],["sibling",T("Sibling","မောင်နှမ")],["grandparent",T("Grandparent","အဘိုးအဘွား")],["grandchild",T("Grandchild","မြေး")],["aunt_uncle",T("Aunt / Uncle","ဦးလေး / အဒေါ်")],["niece_nephew",T("Niece / Nephew","တူ / တူမ")],["cousin",T("Cousin","တစ်ဝမ်းကွဲ")],["in_law",T("In-law","အိမ်ထောင်ဘက် ဆွေမျိုး")],["other",T("Other relative","အခြားဆွေမျိုး")]];for(const [value,label] of options){const o=E("option","",label);o.value=value;if(!value)o.disabled=true;choice.append(o)}choice.value=person.relation||"";let baseline=choice.value;const extra=E("select"),extraLabel=E("label","registration-form");extraLabel.append(E("span","",T("Additional parent (optional)","ဒုတိယမိဘ (ရွေးချယ်နိုင်သည်)")),extra);const refresh=()=>{const primary=choice.value==="parent"?person.id:relations.viewerId;const spouses=new Set((relations.edges||[]).filter(e=>e.relation==="spouse"&&(e.person_id===primary||e.related_person_id===primary)).map(e=>e.person_id===primary?e.related_person_id:e.person_id));extra.replaceChildren();const empty=E("option","",T("No additional parent","ဒုတိယမိဘ မရွေးပါ"));empty.value="";extra.append(empty);for(const p of relations.people.filter(p=>p.id!==person.id&&p.id!==relations.viewerId).sort((a,b)=>Number(spouses.has(b.id))-Number(spouses.has(a.id)))){const o=E("option","",p.displayName+(spouses.has(p.id)?T(" · Suggested"," · အကြံပြု"):""));o.value=p.id;extra.append(o)}extraLabel.hidden=!["child","parent"].includes(choice.value);};const sync=()=>{save.disabled=!choice.value||(choice.value===baseline&&!extra.value)};save.type="button";choice.onchange=()=>{refresh();sync()};extra.onchange=sync;refresh();sync();save.onclick=async()=>{save.disabled=choice.disabled=extra.disabled=true;try{await request("/family/relations",{method:"PATCH",body:{personId:person.id,relatedPersonId:relations.viewerId,relation:choice.value,otherParentId:extraLabel.hidden?"":extra.value}});baseline=choice.value;extra.value="";status.textContent=T("Saved","သိမ်းပြီးပါပြီ");window.JoyfulnestSettingsNotice?.(status.textContent);await reload()}catch(e){status.textContent=e.message}finally{choice.disabled=extra.disabled=false;sync()}};
 editor.append(field,extraLabel,save,cancel,status);
 }
 }} if(row.userId!==actor.id&&allowed.includes(row.role)&&row.status==="invited"){{const roleChoice=selectRole(row.role);card.append(roleChoice,button(T("Approve","အတည်ပြုရန်"),()=>mutate("/auth/invitations",{id:row.id,status:"active",role:roleChoice.value})),button(T("Decline","ငြင်းပယ်ရန်"),()=>mutate("/auth/invitations",{id:row.id,status:"removed"})))};}if(row.userId!==actor.id&&allowed.includes(row.role)&&row.status!=="removed"&&row.status!=="invited"){if(row.status==="active"){const s=selectRole(row.role);card.append(s);dirtySave(card,row.id+":role",T("Save role","Role သိမ်းရန်"),row.role,()=>s.value,v=>s.value=v,[s],v=>({id:row.id,role:v}));}card.append(button(row.status==="suspended"?T("Restore access","ပြန်ဖွင့်ရန်"):T("Suspend access","ယာယီပိတ်ရန်"),()=>mutate("/auth/members",{id:row.id,status:row.status==="suspended"?"active":"suspended"})),button(T("Remove from family","မိသားစုမှ ဖယ်ရှားရန်"),()=>{if(confirm(T("Remove this member's access? Their memories are retained.","ဝင်ရောက်ခွင့် ဖယ်ရှားမည်လား။ အမှတ်တရပုံများ မဖျက်ပါ။")))mutate("/auth/members",{id:row.id,status:"removed"})}))}const details=E("details","jn-member-details"),summary=E("summary","",T("Manage member","မိသားစုဝင် စီမံရန်"));details.append(summary);for(const child of [...card.children])if(child!==head)details.append(child);if(details.children.length>1)card.append(details);card.classList.add("jn-compact-member");members.append(card)}
 for(const row of d.requests){const card=E("div","family-setting-card registration-form");card.append(E("strong","",row.name),E("p","",row.email+" · "+roleNames[row.role]));if(allowed.includes(row.role)){const roleChoice=selectRole(row.role);card.append(roleChoice,button(T("Approve","အတည်ပြုရန်"),()=>mutate("/auth/invitations",{id:row.id,status:"active",role:roleChoice.value})),button(T("Decline","ငြင်းပယ်ရန်"),()=>mutate("/auth/invitations",{id:row.id,status:"removed"})))};pending.append(card)}if(!d.requests.length)pending.append(E("p","",T("No pending requests","စောင့်ဆိုင်းသူ မရှိပါ")));
 for(const row of d.invitations){const card=E("div","family-setting-card registration-form");card.append(E("strong","",row.email),E("p","",roleNames[row.role]+" · "+row.status),E("small","",row.expiresAt.slice(0,10)));if(allowed.includes(row.role)&&!row.acceptedAt){if(row.status==="invited")card.append(button(T("Revoke","ဖျက်သိမ်းရန်"),()=>mutate("/auth/invitations",{id:row.id,action:"revoke"})));card.append(button(T("Renew / share","အသစ်ပြန်ထုတ်ရန်"),async()=>{if(saving)return;saving=true;inviteState();for(const d of drafts.values())d.sync();try{showCode(await request("/auth/invitations",{method:"PATCH",body:{id:row.id,action:"renew"}}),row.email);window.JoyfulnestSettingsNotice?.(T("Invitation renewed.","ဖိတ်ကြားမှု အသစ်ထုတ်ပြီးပါပြီ။"));await reload()}catch(e){msg.textContent=e.message;window.JoyfulnestSettingsNotice?.(e.message,"error")}finally{saving=false;inviteState();for(const d of drafts.values())d.sync()}}))}list.append(card)}if(!d.invitations.length)list.append(E("p","",T("No invitations yet","ဖိတ်ကြားမှု မရှိသေးပါ")));for(const [key,draft] of drafts)if(!draft.connected())drafts.delete(key);}catch(e){msg.textContent=e.message}}
 const inviteState=()=>{create.disabled=saving||!email.validity.valid||!email.value.trim()||!role.value};email.addEventListener("input",inviteState);role.addEventListener("change",inviteState);inviteState();form.onsubmit=async e=>{e.preventDefault();if(saving||create.disabled)return;saving=true;inviteState();try{showCode(await request("/auth/invitations",{method:"POST",body:{email:email.value,role:role.value,...(claimSelect.value==="__new_profile__"?{newPerson:{displayName:inviteName.value,relatedPersonId:inviteRelated.value,relation:inviteRelation.value,otherParentId:inviteRelation.value==="child"?inviteParent.value:""}}:{personId:claimSelect.value})}}),email.value);email.value="";claimSelect.value="";inviteName.value="";inviteRelation.value="";syncInviteProfile();await loadManaged();window.JoyfulnestSettingsNotice?.(T("Invitation created.","ဖိတ်ကြားမှု ဖန်တီးပြီးပါပြီ။"));await reload()}catch(e){msg.textContent=e.message;window.JoyfulnestSettingsNotice?.(e.message,"error")}finally{saving=false;inviteState();for(const d of drafts.values())d.sync()}};await reload();await loadManaged();
 }

function openPrimaryFamilySetup(){
 if(dialog?.open)return;
 const d=E("dialog","registration-dialog"),form=E("div","registration-form"),title=E("h2","",T("Set up my family","မိမိမိသားစုအိမ် စတင်ရန်")),msg=E("p","form-message show"),close=E("button","auth-secondary",T("Close","ပိတ်ရန်")),search=E("input"),find=E("button","auth-secondary",T("Find existing family","ရှိပြီးသား မိသားစု ရှာရန်")),results=E("div","registration-form"),create=E("button","submit-button",T("Create a new family","မိသားစုအိမ်အသစ် ဖန်တီးရန်"));
 dialog=d;msg.setAttribute("role","status");close.onclick=()=>d.close();search.placeholder=T("Family name or code","မိသားစုအမည် သို့မဟုတ် ကုဒ်");search.setAttribute("aria-label",search.placeholder);
 form.append(E("p","",T("Has someone in your family already created a space? Find and join it before creating a new one.","မိသားစုဝင်တစ်ဦးက အိမ်ဆောက်ပြီးပြီဆိုလျှင် အသစ်မဆောက်မီ ရှာဖွေဝင်ရောက်ပါ။")),search,find,results,create,msg);
 find.onclick=async()=>{find.disabled=true;try{const data=await request("/auth/family-setup/search?q="+encodeURIComponent(search.value.trim()));results.replaceChildren();for(const row of data.families){const btn=E("button","auth-secondary",T("Request to join: ","ဝင်ခွင့်တောင်းရန် — ")+row.name);btn.onclick=async()=>{btn.disabled=true;try{await request("/auth/family-setup/join",{method:"POST",body:{code:row.code}});msg.textContent=T("Request submitted. Wait for family owner approval.","တောင်းဆိုမှု ပို့ပြီးပါပြီ။ မိသားစုပိုင်ရှင် အတည်ပြုချက် စောင့်ပါ။");create.disabled=true;find.disabled=true}catch(e){msg.textContent=e.message;btn.disabled=false}};results.append(btn)}if(!data.families.length)results.append(E("p","",T("No matching family","မိသားစု မတွေ့ပါ")))}catch(e){msg.textContent=e.message}finally{if(!create.disabled)find.disabled=false}};
 create.onclick=()=>{const name=E("input"),confirm=E("button","submit-button",T("Confirm & create","အတည်ပြု၍ ဖန်တီးရန်")),back=E("button","auth-secondary",T("Back","ပြန်ရန်"));name.placeholder=T("Family name","မိသားစုအမည်");name.setAttribute("aria-label",name.placeholder);results.replaceChildren(E("p","",T("Only create if your family does not already have a space.","မိသားစုအိမ် မရှိသေးမှသာ အသစ်ဖန်တီးပါ။")),name,confirm,back);back.onclick=()=>results.replaceChildren();confirm.onclick=async()=>{if(name.value.trim().length<2){msg.textContent=T("Enter a family name.","မိသားစုအမည် ထည့်ပါ။");return}confirm.disabled=true;try{const data=await request("/auth/family-setup/create",{method:"POST",body:{familyName:name.value,confirmOneFamily:true,confirmNewFamily:true}});await request("/auth/families",{method:"POST",body:{familyId:data.familyId}});location.href="/"}catch(e){msg.textContent=e.message;confirm.disabled=false}}};
 d.append(title,form,close);d.addEventListener("close",()=>{dialog=null;d.remove()},{once:true});document.body.append(d);d.showModal();
}
window.JoyfulnestOpenPrimaryFamilySetup=openPrimaryFamilySetup;
function familySwitcher(host){
 const card=document.querySelector("#dashboard .family-identity-account");if(!card||card.querySelector(".jn-family-switcher"))return;
 const launch=E("button","auth-secondary jn-family-switcher",T("Switch ▾","ပြောင်းရန် ▾"));launch.type="button";launch.setAttribute("aria-label",launch.textContent);launch.title=T("Family selector","မိသားစု ရွေးချယ်ရန်");card.insertBefore(launch,card.querySelector("#familyIdentityActions"));
 const home=document.getElementById("familyHomeContent"),intro=home.querySelector(".family-home-intro");
 const visit=E("section","jn-guest-visit");visit.hidden=true;intro.after(visit);
 const heading=E("div","jn-guest-welcome"),rooms=E("div","family-space-room-grid"),room=E("section","jn-guest-room");room.hidden=true;visit.append(heading,rooms,room);
 const labels=[["hub","Living Room","မိသားစုဆုံစည်းရာ","Shared family moments","မျှဝေထားသော မိသားစုအမှတ်တရများ","✿"],["memories","Memories","အမှတ်တရများ","Photos and videos shared with you","သင့်နှင့် မျှဝေထားသော ဓာတ်ပုံနှင့် ဗီဒီယိုများ","▧"],["settings","Settings","ဆက်တင်","Account settings","အကောင့်ဆက်တင်","⚙"],["events","Invited Events","ဖိတ်ကြားထားသော အစီအစဉ်များ","Spend time together","အတူတူ အချိန်ဖြုန်းကြမယ်","◷"]];
 let identity="",guestLanguage=document.documentElement.lang,activeRoom="";
 function setDestination(key){window.JoyfulnestGuestDestination=key;window.dispatchEvent(new Event("jn-guest-navigation"))}function closeRoom(){activeRoom="";room.replaceChildren();room.hidden=true;rooms.hidden=false;heading.hidden=false;setDestination("home");}window.JoyfulnestGuestNavigate=key=>{if(window.currentJoyfulnestUser?.role!=="guest")return;if(key!=="settings")window.JoyfulnestGuestSettingsExit?.();if(key==="home")closeRoom();else if(key==="family"||key==="memories"||key==="settings")showRoom(key==="family"?"hub":key)};
 function showRoom(key){
  if(window.currentJoyfulnestUser?.role!=="guest")return;
  if(key==="settings"){closeRoom();window.openFamilySettings?.("personal");return;}
  activeRoom=key;room.replaceChildren();room.hidden=false;rooms.hidden=true;heading.hidden=true;setDestination(key==="hub"?"family":key==="memories"?"memories":key==="settings"?"settings":"home");
  const label=labels.find(x=>x[0]===key),back=E("button","family-home-link",T("← Back to home","← အိမ်သို့ ပြန်ရန်")),title=E("h2","",T(label[1],label[2])),list=E("div","jn-guest-room-list"),msg=E("p","form-message show");
  back.type="button";back.onclick=closeRoom;room.append(back,title,msg,list);

  function openPhoto(src){const d=E("dialog","jn-guest-photo-viewer"),close=E("button","auth-secondary",T("Close","ပိတ်ရန်")),img=E("img");close.type="button";close.onclick=()=>d.close();img.src=src;img.alt=T("Shared photo","မျှဝေထားသော ဓာတ်ပုံ");d.append(close,img);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.addEventListener("click",e=>{if(e.target===d)d.close()});d.showModal();}
  const guestHub=E("button","auth-secondary",T("Shared Family Living Room","မျှဝေထားသော မိသားစု Living Room"));guestHub.type="button";guestHub.hidden=window.currentJoyfulnestUser?.role!=="guest";guestHub.onclick=async()=>{list.replaceChildren();try{const data=await request("/family/hub/posts");for(const p of data.posts){const card=E("div","family-setting-card");card.append(E("strong","",p.authorName),E("p","",p.body));if(p.authorId===window.currentJoyfulnestUser?.id&&window.JoyfulnestContentDeletion){const controls=window.JoyfulnestContentDeletion,postIdentity=controls.identity();const remove=controls.trashButton(T("Delete my post","မိမိပို့စ် ဖျက်ရန်"),async()=>{if(postIdentity!==controls.identity()||!await controls.confirm(T("Delete this post?","ဤပို့စ်ကို ဖျက်မည်လား။"))||postIdentity!==controls.identity())return;try{await request("/family/hub/posts?postId="+encodeURIComponent(p.id),{method:"DELETE"});card.remove()}catch(e){msg.textContent=e.message}});card.append(remove)}const deviceGrid=window.JNHubPhotos?.render(p);if(deviceGrid){card.append(deviceGrid)}else if(p.memoryId){const view=E("button","auth-secondary",T("View shared memory","အမှတ်တရ ကြည့်ရန်"));view.type="button";view.onclick=()=>{const m=E(p.memoryType==="video"?"video":"img");m.style.maxWidth="100%";m.src="/api/family/hub/post-media?postId="+encodeURIComponent(p.id);if(p.memoryType==="video")m.controls=true;view.replaceWith(m)};card.append(view);if(p.memoryType!=="video"){view.onclick();const img=card.querySelector("img");img.loading="lazy";img.decoding="async";const full=E("button","auth-secondary",T("View photo","ဓာတ်ပုံကြည့်ရန်"));full.type="button";full.onclick=()=>openPhoto(img.src);img.onclick=full.onclick;img.style.cursor="zoom-in";card.append(full);}}list.append(card);try{window.JoyfulnestAttachHubInteractions?.(card,p)}catch(e){console.error("Post interactions unavailable",e)}}const draft=E("textarea");draft.maxLength=5000;draft.placeholder=T("Share a moment with everyone","မိသားစုအားလုံးနှင့် မျှဝေရန်");const publish=E("button","auth-secondary",T("Post","တင်ရန်"));publish.onclick=async()=>{if(!draft.value.trim())return;publish.disabled=true;try{await request("/family/hub/posts",{method:"POST",body:{body:draft.value,audience:"guests"}});guestHub.click()}catch(e){msg.textContent=e.message}finally{publish.disabled=false}};if(data.canPost){draft.style.fontSize="16px";publish.type="button";list.prepend(draft,publish);}else list.prepend(E("p","",T("Posting is restricted by the family owner.","မိသားစုပိုင်ရှင်က ပို့စ်တင်ခွင့် ကန့်သတ်ထားပါသည်။")));if(!data.posts.length)list.append(E("p","",T("No shared posts yet","မျှဝေထားသော ပို့စ် မရှိသေးပါ")))}catch(e){msg.textContent=e.message==="Advanced Sharing is off for this family."?T("The family feed is not available for guests. Shared Memories are still available.","ဧည့်သည်များအတွက် မိသားစု feed ကို ဖွင့်မထားပါ။ မျှဝေထားသော အမှတ်တရများကို ဆက်ကြည့်နိုင်ပါသည်။"):e.message}};const guestMem=E("button","auth-secondary",T("Shared Memories","မျှဝေထားသော အမှတ်တရများ"));guestMem.type="button";guestMem.hidden=window.currentJoyfulnestUser?.role!=="guest";guestMem.onclick=async()=>{
 msg.textContent="";list.replaceChildren();const grid=E("div","manus-albums-gallery jn-guest-albums"),more=E("button","auth-secondary",T("Load more","ထပ်မံကြည့်ရန်"));more.type="button";list.append(grid);let offset=0;
 async function openAlbum(album){list.replaceChildren();const back=E("button","family-home-link",T("← All albums","← အယ်လ်ဘမ်များ")),title=E("h3","",album.name),photos=E("div","jn-guest-album-photo-grid"),next=E("button","auth-secondary",T("Load more","ထပ်မံကြည့်ရန်"));back.type=next.type="button";back.onclick=()=>guestMem.onclick();list.append(back,title,photos);let position=0;
 if(new URLSearchParams(location.search).get("jngallery")==="1"){
  const who=window.currentJoyfulnestUser,identity=()=>{const u=window.currentJoyfulnestUser;return u&&u.id===who?.id&&(u.familyId||u.family_id)===(who.familyId||who.family_id)&&u.role==="guest";};
  const isActive=()=>identity()&&photos.isConnected&&activeRoom==="memories"&&!room.hidden;
  import("/assets/js/v8/hub-shared-gallery.mjs?v=07b").then(m=>m.mountSharedAlbumGallery({anchor:photos,albumId:album.id,isActive,guest:true})).catch(()=>{});
 }
 async function load(){next.disabled=true;try{const data=await request("/family/shared-memories?albumId="+encodeURIComponent(album.id)+"&offset="+position);next.remove();for(const p of data.memories){const card=E("article","family-setting-card"),media=E(p.mediaType==="video"?"video":"img");media.src="/api/family/shared-memories/"+encodeURIComponent(p.id);if(p.mediaType==="video"){media.controls=true;media.preload="none"}else{media.loading="lazy";media.decoding="async";media.alt=p.caption||album.name;media.onclick=()=>{const d=E("dialog","jn-guest-album-viewer"),close=E("button","auth-secondary",T("Close","ပိတ်ရန်")),img=E("img"),host=E("div","jn-memory-inline-host");close.type="button";close.onclick=()=>d.close();img.src=media.src;img.alt=media.alt;d.append(close,img,host);document.body.append(d);d.addEventListener("close",()=>{host._disposeMemoryConversation?.();d.remove()},{once:true});d.showModal();window.JoyfulnestMountMemoryConversation({id:p.id},host)};media.style.cursor="zoom-in"}card.append(media);if(p.caption)card.append(E("p","",p.caption));if(p.mediaType==="video"){const interact=E("button","auth-secondary",T("Reactions & comments","တုံ့ပြန်မှုနှင့် မှတ်ချက်များ"));interact.type="button";interact.onclick=()=>{const d=E("dialog","jn-guest-album-viewer"),host=E("div","jn-memory-inline-host"),close=E("button","auth-secondary",T("Close","ပိတ်ရန်"));close.type="button";close.onclick=()=>d.close();d.append(close,host);document.body.append(d);d.addEventListener("close",()=>{host._disposeMemoryConversation?.();d.remove()},{once:true});d.showModal();window.JoyfulnestMountMemoryConversation({id:p.id},host)};card.append(interact);}photos.append(card)}position+=data.memories.length;if(data.hasMore)list.append(next);else if(!position)photos.append(E("p","jn-shared-legacy-empty",T("No shared memories yet","မျှဝေထားသော အမှတ်တရ မရှိသေးပါ")))}catch(e){msg.textContent=e.message;list.append(next)}finally{next.disabled=false}}next.onclick=load;await load()}
 async function load(){more.disabled=true;try{const data=await request("/family/shared-memories?albums=1&offset="+offset);more.remove();for(const album of data.albums){const card=E("article","manus-album-card memory-uploaded-album-card"),cover=E("div","manus-album-cover"),info=E("div","manus-album-info");card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label",T("Open album ","အယ်လ်ဘမ်ဖွင့်ရန် ")+album.name);if(album.coverId){const image=E("img");image.loading="lazy";image.decoding="async";image.alt=album.name;image.onload=()=>image.classList.add("is-cover-ready");image.onerror=()=>image.replaceWith(E("span","manus-album-cover-empty"));image.src="/api/family/shared-memories/"+encodeURIComponent(album.coverId);cover.append(image)}else cover.append(E("span","manus-album-cover-empty"));cover.append(E("span","manus-album-cover-count",T(album.count+" memories","အမှတ်တရ "+album.count+" ခု")));info.append(E("div","manus-album-meta",album.momentDate||""),E("h3","",album.name),E("p","manus-album-story-copy",album.aboutNotes||T("A collection of moments, kept together.","အမှတ်တရများကို အတူတကွ သိမ်းထားသည့်နေရာ။")));card.append(cover,info);card.onclick=()=>openAlbum(album);card.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openAlbum(album)}};grid.append(card)}offset+=data.albums.length;if(data.hasMore)list.append(more);else if(!offset)list.append(E("p","",T("No shared albums yet","မျှဝေထားသော အယ်လ်ဘမ် မရှိသေးပါ")))}catch(e){msg.textContent=e.message;list.append(more)}finally{more.disabled=false}}more.onclick=load;await load()
 };const guestCalendar=E("button","auth-secondary",T("Invited Events","ဖိတ်ကြားထားသော အစီအစဉ်များ"));guestCalendar.type="button";guestCalendar.hidden=guestMem.hidden;guestCalendar.onclick=async()=>{list.replaceChildren();msg.textContent="";const start=E("input"),end=E("input"),search=E("button","auth-secondary",T("View dates","ရက်စွဲအလိုက်ကြည့်ရန်")),results=E("div","registration-form");start.type=end.type="date";const today=new Date(),later=new Date(today.getTime()+30*86400000);start.value=today.toISOString().slice(0,10);end.value=later.toISOString().slice(0,10);search.type="button";search.onclick=async()=>{results.replaceChildren();try{const data=await request("/family/rooms/calendar?from="+encodeURIComponent(start.value)+"&to="+encodeURIComponent(end.value));for(const event of data.events){const card=E("div","family-setting-card");card.append(E("strong","",event.title),E("p","",event.date+" "+(event.time||"")),E("p","",event.location||""),E("p","",event.notes||""));results.append(card)}if(!data.events.length)results.append(E("p","",T("No invited events","ဖိတ်ကြားထားသော အစီအစဉ် မရှိပါ")))}catch(e){msg.textContent=e.message}};list.append(start,end,search,results);await search.onclick()};
  const selected=key==="hub"?guestHub:key==="memories"?guestMem:guestCalendar;
  selected.onclick();room.scrollIntoView({block:"start"});
 }
 window.JoyfulnestGuestShortcuts=()=>{
  const u=window.currentJoyfulnestUser,isGuest=u?.role==="guest",next=isGuest?u.id+":"+u.familyId:"";
  visit.hidden=!isGuest;intro.hidden=isGuest;host.classList.toggle("jn-guest-header",isGuest);launch.textContent=T("Switch ▾","ပြောင်းရန် ▾");launch.setAttribute("aria-label",T("Family selector","မိသားစု ရွေးချယ်ရန်"));launch.title=launch.getAttribute("aria-label");
  if(next!==identity){identity=next;closeRoom();}
  if(!isGuest)return;
  if(guestLanguage!==document.documentElement.lang){guestLanguage=document.documentElement.lang;if(activeRoom==="settings")showRoom("settings");else if(activeRoom){const previous=room.querySelector("textarea")?.value;const active=activeRoom;showRoom(active);if(previous){const observer=new MutationObserver(()=>{const draft=room.querySelector("textarea");if(draft){draft.value=previous;observer.disconnect()}});observer.observe(room,{childList:true,subtree:true});setTimeout(()=>observer.disconnect(),5000)}}}
  document.getElementById("dashboardSubtitle").textContent=T("Welcome to the family you are visiting.","သင်အလည်လာသော မိသားစုအိမ်မှ ကြိုဆိုပါတယ်။");
  heading.replaceChildren(E("p","card-kicker",T("YOU ARE VISITING","အလည်လာနေပါသည်")),E("h2","",u.familyName||document.getElementById("familyName").textContent),E("p","",T("Make yourself at home. Enjoy the moments shared with you.","အိမ်မှာလိုပဲ နွေးနွေးထွေးထွေး နားနေပြီး မျှဝေထားသော အမှတ်တရများကို ခံစားပါ။")));
  for(const entry of labels){const [key,en,my,desc,descMy]=entry,artIndex={hub:0,memories:1,settings:5,events:3}[key];let b=rooms.querySelector(`[data-guest-room="${key}"]`);if(!b){b=E("button","family-space-room room-art-"+artIndex);b.dataset.guestRoom=key;b.type="button";const art=E("span","family-space-room-art editorial-art editorial-art-"+artIndex);art.setAttribute("aria-hidden","true");b.append(art,E("span","card-kicker"),E("strong"),E("small"),E("span","family-space-room-link"));b.onclick=()=>showRoom(key);rooms.append(b);}b.querySelector(".card-kicker").textContent=T("WELCOME IN","ဝင်ရောက်ပါ");b.querySelector("strong").textContent=T(en,my);b.querySelector("small").textContent=T(desc,descMy);b.querySelector(".family-space-room-link").textContent=T("OPEN →","ဝင်ရန် →");}
 };
 window.JoyfulnestGuestShortcuts();
  launch.onclick=async()=>{
 if(dialog?.open)return;
 const d=E("dialog","registration-dialog jn-family-selector"),title=E("h2","",T("Family selector","မိသားစု ရွေးချယ်ရန်")),list=E("div","jn-family-options"),msg=E("p","form-message show"),close=E("button","auth-secondary",T("Close","ပိတ်ရန်")),join=E("button","auth-secondary jn-family-join",T("+ Join another family","+ အခြားမိသားစုသို့ ဝင်ရန်"));
 dialog=d;title.id="jnFamilySelectorTitle";d.setAttribute("aria-labelledby",title.id);msg.setAttribute("role","status");close.type=join.type="button";close.onclick=()=>d.close();close.autofocus=true;
 const f=E("form","registration-form"),code=E("input"),send=E("button","submit-button",T("Accept invitation","ဖိတ်ကြားမှု လက်ခံရန်")),cancel=E("button","auth-secondary",T("Back to families","မိသားစုစာရင်းသို့ ပြန်ရန်"));
 f.hidden=true;code.placeholder=T("Invitation code","ဖိတ်ကြားကုဒ်");code.setAttribute("aria-label",code.placeholder);code.required=true;code.minLength=code.maxLength=32;code.value=inviteCode();code.autocomplete="off";code.autocapitalize="off";code.spellcheck=false;send.type="submit";cancel.type="button";f.append(E("p","",T("Enter the invitation code shared by the family.","မိသားစုမှ ပေးထားသော ဖိတ်ကြားကုဒ် ထည့်ပါ။")),code,send,cancel);
 let busy=false;
 function lock(active){busy=active;for(const button of d.querySelectorAll("button"))button.disabled=active;code.disabled=active;}
 function showJoin(active){f.hidden=!active;list.hidden=join.hidden=active;setup.hidden=active||!setup.dataset.available;title.textContent=active?T("Join another family","အခြားမိသားစုသို့ ဝင်ရန်"):T("Family selector","မိသားစု ရွေးချယ်ရန်");msg.textContent="";(active?cancel:join).focus({preventScroll:true});}
 join.onclick=()=>showJoin(true);cancel.onclick=()=>showJoin(false);
 const header=E("div","registration-heading");header.append(title,close);const setup=E("button","submit-button",T("Set up my family","မိမိမိသားစုအိမ် စတင်ရန်"));setup.hidden=true;setup.onclick=()=>{d.close();setTimeout(openPrimaryFamilySetup,0)};d.append(header,list,setup,join,f,msg);d.addEventListener("cancel",e=>{if(busy)e.preventDefault()});d.addEventListener("close",()=>{dialog=null;d.remove();launch.focus()},{once:true});document.body.append(d);d.showModal();close.focus();
 f.onsubmit=async e=>{e.preventDefault();if(busy)return;lock(true);try{await request("/auth/guest-invitation",{method:"POST",body:{code:code.value.trim()}});sessionStorage.removeItem("jn_invite");code.value="";lock(false);showJoin(false);msg.textContent=T("Request submitted. Wait for owner/admin approval.","တောင်းဆိုမှု ပို့ပြီးပါပြီ။ Owner/Admin အတည်ပြုချက် စောင့်ပါ။")}catch(e){msg.textContent=e.message}finally{lock(false)}};
 const householdKinds={my_family:["My family","မိမိမိသားစု"],acquaintance:["Acquaintance’s family","အသိမိတ်ဆွေမိသားစု"],my_parents:["My parents’ family","မိဘ (မိမိဘက်) မိသားစု"],spouse_parents:["Spouse’s parents’ family","မိဘ (အိမ်ထောင်ဖက်ဘက်) မိသားစု"],my_elder_brother:["My elder brother’s family","အစ်ကို (မိမိဘက်) မိသားစု"],my_younger_brother:["My younger brother’s family","ညီ (မိမိဘက်) မိသားစု"],my_elder_sister:["My elder sister’s family","အစ်မ (မိမိဘက်) မိသားစု"],my_younger_sister:["My younger sister’s family","ညီမ (မိမိဘက်) မိသားစု"],spouse_siblings:["Spouse’s sibling’s family","အိမ်ထောင်ဖက်ဘက် မောင်နှမ မိသားစု"],my_sibling:["My sibling’s family","မောင်နှမ (မိမိဘက်) မိသားစု"],spouse_family:["Spouse’s family","အိမ်ထောင်ဖက်၏ မိသားစု"],extended_family:["Extended family","ဆွေမျိုးမိသားစု"],friend:["Friend’s family","သူငယ်ချင်းမိသားစု"]};
 const defaultKind=item=>item.role==="guest"?(householdKinds[item.relationshipKind]&&item.relationshipKind!=="my_family"?item.relationshipKind:"acquaintance"):"my_family";
 const kindLabel=k=>T(...householdKinds[k]);
 function editorFor(item,wrapper){
  const edit=E("button","auth-secondary jn-family-label-edit",T("Edit name","အမည် ပြင်ရန်"));edit.type="button";edit.setAttribute("aria-label",T("Edit relationship and name for ","တော်စပ်ပုံနှင့် အမည်ပြင်ရန် — ")+item.name);
  edit.onclick=()=>{if(busy)return;const existing=list.querySelector(".jn-family-label-form");if(existing){const same=existing.parentElement===wrapper;existing.remove();if(same)return;}
   const form=E("form","registration-form jn-family-label-form"),relationship=E("select"),name=E("input"),relationshipLabel=E("label","",T("Relationship to my family","မိမိနှင့် တော်စပ်ပုံ")),nameLabel=E("label","",T("Personal name (optional)","မိမိစိတ်ကြိုက် အမည် (မဖြစ်မနေ မဟုတ်ပါ)")),save=E("button","submit-button",T("Save","သိမ်းရန်")),cancelEdit=E("button","auth-secondary",T("Cancel","ပယ်ဖျက်ရန်"));
   if(item.role==="guest"){const suggested=householdKinds[item.suggestedRelationshipKind]?item.suggestedRelationshipKind:defaultKind(item),auto=E("option","",T("Automatic: ","အလိုအလျောက် — ")+kindLabel(suggested));auto.value="auto";relationship.append(auto)}for(const k of Object.keys(householdKinds).filter(k=>item.role==="guest"?k!=="my_family":k==="my_family")){const o=E("option","",kindLabel(k));o.value=k;relationship.append(o)}relationship.value=item.role==="guest"?(item.relationshipOverride||defaultKind(item)):"my_family";relationshipLabel.append(relationship);name.value=item.nickname||"";name.maxLength=80;nameLabel.append(name);save.type="submit";cancelEdit.type="button";cancelEdit.onclick=()=>{form.remove();edit.focus()};form.append(E("p","",T("Only you see these labels.","ဤအမည်များကို မိမိတစ်ဦးတည်း မြင်နိုင်ပါသည်။")),relationshipLabel,nameLabel,save,cancelEdit);wrapper.append(form);relationship.focus();
   form.onsubmit=async ev=>{ev.preventDefault();if(busy)return;lock(true);try{await request("/auth/families",{method:"PATCH",body:{familyId:item.id,relationshipKind:relationship.value,nickname:name.value}});lock(false);await loadFamilies();msg.textContent=T("Family name saved.","မိသားစုအမည် သိမ်းပြီးပါပြီ။")}catch(e){msg.textContent=e.message}finally{lock(false)}};
  };return edit;
 }
 async function loadFamilies(){
 list.replaceChildren(E("p","jn-family-loading",T("Loading families…","မိသားစုစာရင်း ရယူနေပါသည်…")));list.setAttribute("aria-busy","true");
 try{const data=await request("/auth/families");if(!d.open)return;list.replaceChildren();const families=[...data.families].sort((a,b)=>Number(b.id===data.currentFamilyId)-Number(a.id===data.currentFamilyId)||Number(a.role==="guest")-Number(b.role==="guest"));
 setup.dataset.available=families.some(item=>item.role!=="guest")?"":"yes";setup.hidden=!setup.dataset.available;for(const item of families){const current=item.id===data.currentFamilyId,b=E("button","jn-family-option"),avatar=E("span","jn-family-option-avatar",(item.name||"?").trim().charAt(0).toUpperCase()),copy=E("span","jn-family-option-copy"),state=E("span","jn-family-option-state",current?"✓":"›");b.type="button";avatar.setAttribute("aria-hidden","true");state.setAttribute("aria-hidden","true");copy.append(E("strong","",item.nickname||item.name),E("small","",kindLabel(defaultKind(item))+(current?" · "+T("Current","လက်ရှိ"):"")));if(item.nickname&&item.nickname!==item.name)copy.append(E("small","",item.name));b.append(avatar,copy,state);if(current){b.setAttribute("aria-current","true");b.onclick=()=>d.close()}else b.onclick=async()=>{if(busy)return;lock(true);msg.textContent=T("Switching family…","မိသားစု ပြောင်းနေပါသည်…");try{await request("/auth/families",{method:"POST",body:{familyId:item.id}});location.href="/"}catch(e){msg.textContent=e.message;lock(false);b.focus()}};const wrapper=E("div","jn-family-label-row");wrapper.append(b,editorFor(item,wrapper));list.append(wrapper)}
 if(!families.length)list.append(E("p","",T("No family spaces yet","မိသားစု မရှိသေးပါ")));
 }catch(e){if(!d.open)return;const retry=E("button","auth-secondary",T("Try again","ထပ်စမ်းရန်"));retry.type="button";retry.onclick=loadFamilies;list.replaceChildren(E("p","",T("Could not load families.","မိသားစုစာရင်း ရယူ၍ မရပါ။")),retry)}finally{list.removeAttribute("aria-busy")}
 }
 await loadFamilies();

 };
 }
 function init(){const presenceHost=document.querySelector(".dashboard-top-controls");if(presenceHost){notificationInbox(presenceHost);familySwitcher(presenceHost)}const match=location.hash.match(/^#invite=([a-f0-9]{32})$/i);if(match){sessionStorage.setItem("jn_invite",match[1]);history.replaceState(null,"",location.pathname);showLoginPage();open();}const h=document.getElementById("familySettingsPage");if(h)new MutationObserver(()=>{if(h.hidden)document.getElementById("jnInvitationPanel")?.remove();else invitationPanel()}).observe(h,{attributes:true,attributeFilter:["hidden"]});labels();document.getElementById("openRegistration")?.addEventListener("click",()=>open());new MutationObserver(()=>{labels();window.JoyfulnestGuestShortcuts?.()}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});const auth=new URLSearchParams(location.search).get("auth");if(!auth)return;history.replaceState(null,"",location.pathname+"#loginPage");showLoginPage();if(auth==="google_link_session"){confirmSignedInGoogleLink();return}if(auth==="google_link"){linkExistingGoogle();return}if(auth==="google_register"){open(true);return}if(auth==="waiting"){Promise.resolve(window.jnInitialSessionCheck).then(()=>{if(!window.currentJoyfulnestUser&&!dialog?.open)waiting()});return}const messages={google_setup:"Google sign-in is not configured yet.",google_cancelled:"Google sign-in was cancelled or the session expired.",google_expired:"Google sign-in expired. Try again.",google_token:"Google authentication could not complete. Check the authorized callback URL.",google_profile:"Google profile could not be read.",google_unverified:"Use a Google account with a verified email.",google_link_relogin:"Sign out and sign in with your existing Joyfulnest password, then connect Google within 15 minutes.",google_link_email_mismatch:"Choose the Google account with the same email as your signed-in Joyfulnest account.",google_link_conflict:"This Google account is already linked to another account.",google_existing:"An account already exists for this email. Sign in with your password.",google_disabled:"This account is not active."};const m=document.getElementById("formMessage");if(m){m.textContent=messages[auth]||"Google sign-in could not complete.";m.className="form-message show error"}}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
