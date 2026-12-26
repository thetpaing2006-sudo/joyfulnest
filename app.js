function storageMeter(label,used,limit,unit=""){
 const row=document.createElement("div");row.style.cssText="display:grid;gap:6px;margin:14px 0;min-width:0";const head=document.createElement("div");head.style.cssText="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:14px";const name=document.createElement("strong");name.textContent=label;const val=document.createElement("span");const known=Number.isFinite(used)&&Number.isFinite(limit)&&limit>0;val.textContent=known?used.toLocaleString(undefined,{maximumFractionDigits:1})+" / "+limit.toLocaleString(undefined,{maximumFractionDigits:1})+unit:"Unavailable";head.append(name,val);row.append(head);if(known){const p=document.createElement("progress");p.max=limit;p.value=Math.min(used,limit);p.setAttribute("aria-label",label);p.style.cssText="width:100%;height:9px;accent-color:"+(used/limit>=.9?"#d99b65":"#77bdaa");row.append(p);}return row;
}
// Display-only Myanmar word boundaries and bounded two-line title fitting.
function fitMemoryTitle(node,value,min,max,clampTitle=true){
 const raw=String(value||"");
 node.textContent=raw;
 if(/[\u1000-\u109f\uaa60-\uaa7f\ua9e0-\ua9ff]/u.test(raw)){
  node.lang="my";
  try{const segments=[...new Intl.Segmenter("my",{granularity:"word"}).segment(raw)];
   node.replaceChildren();
   segments.forEach((part,i)=>{if(i&&part.isWordLike&&segments[i-1].isWordLike)node.append(document.createElement("wbr"));node.append(document.createTextNode(part.segment));});
  }catch{}
 }else node.removeAttribute("lang");
 node.classList.add("memory-fit-title");
 node.classList.toggle("memory-fit-clamp",clampTitle);
 node.title=raw;
 const fit=()=>{
  if(!node.isConnected||!node.clientWidth)return;
  node.classList.remove("memory-fit-clamp");
  const typeScale=Number(getComputedStyle(document.documentElement).getPropertyValue("--jn-type-heading-scale"))||1;
  const floor=Math.max(12,min*typeScale),ceiling=Math.max(floor,max*typeScale);
  node.style.removeProperty("--memory-fit-size");
  const base=Math.min(ceiling,parseFloat(getComputedStyle(node).fontSize)||ceiling);
  let size=Math.max(floor,base);
  node.style.setProperty("--memory-fit-size",size+"px");
  while(size>floor&&node.scrollHeight>parseFloat(getComputedStyle(node).lineHeight)*2+2){
   size=Math.max(floor,size-1);node.style.setProperty("--memory-fit-size",size+"px");
  }
  node.classList.toggle("memory-fit-clamp",clampTitle);
 };
 node._memoryRefit=fit;
 requestAnimationFrame(fit);
 if(document.fonts?.ready)document.fonts.ready.then(fit);
 if(typeof ResizeObserver!=="undefined"){
  node._memoryFitObserver?.disconnect();
  let width=0;
  const observer=new ResizeObserver(()=>{if(!node.isConnected){observer.disconnect();return;}if(node.clientWidth!==width){width=node.clientWidth;fit();}});
  observer.observe(node);node._memoryFitObserver=observer;
 }
}
const translations = {
  my: {
    eyebrow:"သင့်မိသားစုအတွက် ကိုယ်ပိုင်နေရာလေး",
    headline:"သင့်မိသားစုအတွက်<br><em>ကိုယ်ပိုင်နေရာလေး။</em>",
    intro:"မိသားစုရဲ့ နေ့စဉ်ဘဝကို ပိုမိုစည်းလုံးပြီး အမှတ်တရတွေကို အတူတူဖန်တီးလိုက်ပါ။",
    feature1:"မိသားစုအမှတ်တရများ",feature1Desc:"ဓာတ်ပုံ၊ ဗီဒီယိုနှင့် မျှဝေမှုများ",
    feature2:"နေ့စဉ်အစီအစဉ်များ",feature2Desc:"Calendar နှင့် လုပ်စရာများ",
    feature3:"စားသောက်ရေး",feature3Desc:"Menu၊ Recipe နှင့် Grocery List",
    feature4:"မိသားစုငွေကြေး",feature4Desc:"ဝင်ငွေ၊ ထွက်ငွေနှင့် Saving",
    feature5:"တစ်ဦးချင်းကိုယ်ပိုင်နေရာများ",feature5Desc:"မိသားစုဝင်တိုင်းအတွက် ကိုယ်ပိုင်အခန်းနှင့် လုပ်ဆောင်စရာများ",
    brandLine:"A Place to Belong",
    welcome:"ပြန်လည်ကြိုဆိုပါတယ်",loginTitle:"Joyfulnest သို့ ဝင်ပါ",
    loginSubtitle:"သင့် Joyfulnest Account ဖြင့် ဝင်ရောက်ပါ။",
    emailLabel:"အီးမေးလ်",passwordLabel:"စကားဝှက်",remember:"ဒီစက်မှာ မှတ်ထားရန်",
    forgot:"စကားဝှက်မေ့နေပါသလား?",signIn:"ဝင်ရောက်မည်",
    invite:"",
    footer:"မိသားစုအတူတကွ ပိုမိုနီးကပ်စေဖို့",navSpace:"ကျွန်ုပ်တို့၏နေရာ",navStory:"ကျွန်ုပ်တို့အကြောင်း",heroCta:"Joyfulnest ကို လေ့လာရန်",strip:"အတူရှိတဲ့ အခိုက်အတန့်တိုင်းက တန်ဖိုးရှိတဲ့ အမှတ်တရပါ။",spacesKicker:"မိသားစုနဲ့ နေ့တိုင်း ပိုမိုနီးကပ်ဖို့",spacesTitle:"မိသားစုအတွက် လိုအပ်သမျှ<br><em>တစ်နေရာတည်းမှာ စုစည်းပါ။</em>",spacesIntro:"နေ့စဉ်အစီအစဉ်များနဲ့ မိသားစုအမှတ်တရများကို အတူတကွ စုစည်းထားပါ။",aboutKicker:"ပိုမိုနီးကပ်စွာ အတူရှိဖို့",aboutTitle:"နေ့စဉ်အခိုက်အတန့်တိုင်းမှာ နီးကပ်စွာ။<br><em>အရေးကြီးတဲ့အချိန်တိုင်းမှာ အတူတကွ။</em>",aboutText1:"နေ့တိုင်းပြောဖြစ်တဲ့ စကားလေးတွေကနေ အချိန်ကြာကြာ သိမ်းထားချင်တဲ့ အမှတ်တရတွေအထိ — Joyfulnest က မိသားစုအတွက် ကိုယ်ပိုင်ဒစ်ဂျစ်တယ်အိမ်လေးတစ်ခုပါ။",aboutText2:"ကိုယ်ပိုင် Account ဖြင့် ဝင်ရောက်ပြီး မိမိမိသားစုအဖွဲ့သို့ Join လုပ်နိုင်သလို Family အသစ်တစ်ခုကိုလည်း ဖန်တီးနိုင်ပါတယ်။",loginIntro:"ကိုယ်ပိုင် Account ဖြင့် ဝင်ရောက်ပြီး မိမိ Family အဖွဲ့ကို Join လုပ်ပါ၊ သို့မဟုတ် Family အသစ်တစ်ခု ဖန်တီးပါ။",theme:"အမှောင်",backHome:"ပင်မစာမျက်နှာသို့ ပြန်သွားရန်",theme:"အမှောင်",hubBack:"ပင်မ",familySettings:"Family Settings",settingsBack:"Family Room",familySettingsTitle:"ဆက်တင်များ",familyPhotoTitle:"Family Profile Picture",familyPhotoLater:"Family profile photo selection from Memories is planned.",uploadPhotoLater:"Upload Photo · Coming later",familyNameLabel:"Family Name",familyNameHelp:"This name will appear across your Family Room and Family Hub.",cardPhotosTitle:"Dashboard Card Photos",cardPhotosLater:"Choose photos from your family Memories in a future update.",changeLater:"Change · Later",saveChanges:"Save Changes",hubIntro:"မိသားစုရဲ့ နေ့စဉ်အကြောင်းအရာလေးတွေကို တစ်နေရာတည်းမှာ မျှဝေပါ။",hubYourSpace:"မိသားစုရဲ့ ကိုယ်ပိုင်နေရာ",hubPrivate:"ဖိတ်ကြားထားသူများသာ ကြည့်ရှုနိုင်သည်",hubGentleTitle:"နေ့တိုင်း ပိုမိုနီးကပ်စွာ။",hubGentleText:"မိသားစုဝင်တွေအတွက်သာ သီးသန့်မျှဝေတဲ့ နေရာလေးပါ။",hubComposerHint:"မိသားစုနဲ့ မျှဝေချင်တဲ့ အကြောင်းအရာလေး ရှိပါသလား။",hubAddPost:"Post အသစ်တင်ရန်",hubPostPlaceholder:"မိသားစုနဲ့ မျှဝေချင်တာလေး ရေးပါ...",hubPostPreviewNote:"ဤ Post ကို မိသားစုဝင်များသာ မြင်နိုင်ပါသည်။",hubCancel:"မလုပ်တော့ပါ",hubPost:"တင်မည်",hubLatest:"နောက်ဆုံးမျှဝေထားမှုများ",hubPreviewLabel:"မိသားစုဝင်များသာ",hubToday:"ယနေ့ · မိသားစုဝင်",hubYesterday:"မနေ့က · မိသားစုဝင်",hubPostOne:"ဒီနေ့ အားလုံးအတူတူ နေ့လယ်စာစားခဲ့ကြတာ ပျော်စရာလေးပါ ❤️",hubPostTwo:"အမှတ်တရလေးတွေကို ဒီနေရာမှာ အတူတူ သိမ်းထားကြရအောင်။",hubLike:"ကြိုက်နှစ်သက်သည်",hubComment:"မှတ်ချက်",hubDemo:"နမူနာ Post",hubEnd:"လောလောဆယ် ကြည့်ရှုပြီးပါပြီ။",
    demoMessage:"Login စနစ်ကို မချိတ်ဆက်ရသေးပါ။ Preview အတွက်သာ ဖြစ်ပါတယ်。",
    signingIn:"ဝင်ရောက်နေပါသည်...",loginFailed:"အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်။",
    loginError:"ယခုအချိန်တွင် ဝင်ရောက်၍မရပါ။ ခဏနေမှ ထပ်ကြိုးစားပါ။",loginSuccess:"အောင်မြင်စွာ ဝင်ရောက်ပြီးပါပြီ။"
  },
  en: {
    eyebrow:"A little space for your family",
    headline:"A little world<br><em>for your family.</em>",
    intro:"Bring everyday family life closer together and create more memories, side by side.",
    feature1:"Family memories",feature1Desc:"Photos, videos and sharing",
    feature2:"Everyday plans",feature2Desc:"Calendar and to-dos",
    feature3:"Dining & kitchen",feature3Desc:"Menus, recipes and grocery lists",
    feature4:"Family finances",feature4Desc:"Income, expenses and savings",
    feature5:"Personal spaces",feature5Desc:"A private room and activities for every family member",
    brandLine:"A Place to Belong",
    welcome:"WELCOME BACK",loginTitle:"Sign in to Joyfulnest",
    loginSubtitle:"Sign in with your Joyfulnest account.",
    emailLabel:"Email address",passwordLabel:"Password",remember:"Remember me",
    forgot:"Forgot password?",signIn:"Sign in",
    invite:"",
    footer:"A little closer, every day",navSpace:"Our space",navStory:"Our story",heroCta:"Explore Joyfulnest",strip:"Little moments. Lasting memories.",spacesKicker:"MADE FOR EVERYDAY TOGETHERNESS",spacesTitle:"Everything your family needs,<br><em>in one lovely place.</em>",spacesIntro:"Bring family life, plans and memories together in one place.",aboutKicker:"A LITTLE MORE CONNECTED",aboutTitle:"Closer in the little things.<br><em>Together in the big ones.</em>",aboutText1:"From everyday conversations to memories worth keeping, Joyfulnest is a digital home made for your family.",aboutText2:"Sign in with your own account to join an existing family or create a new one.",loginIntro:"Sign in with your own account, then join a family or create a new one.",theme:"Dark mode",backHome:"Back to home",theme:"Dark mode",hubBack:"Home",familySettings:"Family Settings",settingsBack:"Family Room",familySettingsTitle:"Settings",familyPhotoTitle:"Family Profile Picture",familyPhotoLater:"Family profile photo selection from Memories is planned.",uploadPhotoLater:"Upload Photo · Coming later",familyNameLabel:"Family Name",familyNameHelp:"This name will appear across your Family Room and Family Hub.",cardPhotosTitle:"Dashboard Card Photos",cardPhotosLater:"Choose photos from your family Memories in a future update.",changeLater:"Change · Later",saveChanges:"Save Changes",hubIntro:"Share the little moments of family life, all in one place.",hubYourSpace:"Your family space",hubPrivate:"Private to invited members",hubGentleTitle:"A little closer, every day.",hubGentleText:"A private place for the people who matter most.",hubComposerHint:"Have a little something to share with your family?",hubAddPost:"Add Post",hubPostPlaceholder:"Write a little something for your family...",hubPostPreviewNote:"Only active members of your family can see this post.",hubCancel:"Cancel",hubPost:"Post",hubLatest:"Latest moments",hubPreviewLabel:"Family only",hubToday:"Today · Family member",hubYesterday:"Yesterday · Family member",hubPostOne:"A lovely little family lunch together today ❤️",hubPostTwo:"Let’s keep our favourite family memories together, right here.",hubLike:"Like",hubComment:"Comment",hubDemo:"Sample post",hubEnd:"You’re all caught up for now.",
    demoMessage:"Authentication is not connected yet. This is a visual preview.",
    signingIn:"Signing in...",loginFailed:"The email or password is incorrect.",
    loginError:"Unable to sign in right now. Please try again.",loginSuccess:"Signed in successfully."
  }
};
const root=document.documentElement;
/* Apply typography saved from the Admin Preview on this browser. */
const typographyDefaults={
  bodyFont:"MyanmarPauklay/MyanmarPauklay.ttf",
  headingFont:"MyanmarPauklay/MyanmarPauklay.ttf",
  englishBody:"DM Sans",
  englishHeading:"Playfair Display"
};
const typographyFontCache=new Map();
function loadMyanmarFont(path,role){
  if(!path)return role==="body"?"MyanmarSansPro":"MasterpieceUniRound";
  if(typographyFontCache.has(path))return typographyFontCache.get(path);
  const family="Joyfulnest_"+path.split("/").pop().replace(/[^a-z0-9]/gi,"_")+"_"+role;
  const style=document.createElement("style");
  style.textContent='@font-face{font-family:"'+family+'";src:url("./assets/fonts/'+path.replace(/"/g,"%22")+'") format("truetype");font-style:normal;font-weight:100 900;font-display:swap}';
  document.head.appendChild(style);typographyFontCache.set(path,family);return family;
}
const loadedEnglishFonts=new Set(["DM Sans","Playfair Display"]);
function loadEnglishFont(name){
  if(!name||["Arial","system-ui","Georgia"].includes(name)||loadedEnglishFonts.has(name))return;
  const link=document.createElement("link");link.rel="stylesheet";
  link.href="https://fonts.googleapis.com/css2?family="+encodeURIComponent(name).replace(/%20/g,"+")+"&display=swap";
  document.head.appendChild(link);loadedEnglishFonts.add(name);
}
function applyTypography(){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem("joyfulnest-font-preview")||"{}")||{};}catch(error){}
  const settings={...saved,...typographyDefaults};
  const mmBody=loadMyanmarFont(settings.bodyFont,"body");
  const mmHeading=loadMyanmarFont(settings.headingFont,"heading");
  loadEnglishFont(settings.englishBody);loadEnglishFont(settings.englishHeading);loadEnglishFont("Caveat");
  root.style.setProperty("--font-myanmar-body",'"'+mmBody+'"');
  root.style.setProperty("--font-myanmar-heading",'"'+mmHeading+'"');
  root.style.setProperty("--font-english-ui",'"'+settings.englishBody+'"');
  root.style.setProperty("--font-english-heading",'"'+settings.englishHeading+'"');
}

const languageButtons=[...document.querySelectorAll("[data-language]")];
const themeToggles=[...document.querySelectorAll(".theme-button")];
let language=localStorage.getItem("joyfulnest-language")||"my";
let theme=localStorage.getItem("joyfulnest-theme")||"system";
function applyLanguage(next){
  language=next;localStorage.setItem("joyfulnest-language",next);
  root.lang=next;
  const newAlbum=document.getElementById("newMemoryAlbumName");if(newAlbum)newAlbum.placeholder=homeText("New album name","အယ်လ်ဘမ်အသစ် အမည်");const newOption=document.querySelector("#memoryAlbumSelect option[value=\"__new__\"]");if(newOption)newOption.textContent=homeText("+ Create a new album","+ အယ်လ်ဘမ်အသစ် ဖန်တီးရန်");if(!document.getElementById("memoryUploadNote")?.hidden&&!document.getElementById("uploadMemoryNow")?.disabled)renderMemoryDrafts();
  document.querySelectorAll("[data-jn-en]").forEach(el=>el.textContent=next==="my"?el.dataset.jnMy:el.dataset.jnEn);
  const search=document.getElementById("manusAlbumSearch");if(search){search.placeholder=next==="my"?"အမှတ်တရ ရှာရန်":"Search memories";search.setAttribute("aria-label",search.placeholder);}
  document.querySelectorAll("[data-room-en]").forEach(el=>el.textContent=next==="my"?el.dataset.roomMy:el.dataset.roomEn);
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el=>{const key=el.dataset.i18nPlaceholder;if(Object.prototype.hasOwnProperty.call(translations[next],key))el.placeholder=translations[next][key];});
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    const key=el.dataset.i18n;
    if(Object.prototype.hasOwnProperty.call(translations[next],key))el.innerHTML=translations[next][key];
  });
  languageButtons.forEach(btn=>btn.classList.toggle("active",btn.dataset.language===next));
  document.getElementById("email").placeholder="name@example.com";
  applyTheme(theme);
  window.JoyfulnestRooms.refresh();
  window.JoyfulnestSpace?.applyCopy();
  if(!document.getElementById("dashboard").hidden && window.currentJoyfulnestUser){renderDashboard(window.currentJoyfulnestUser,{languageOnly:true});loadFamilyHome(window.currentJoyfulnestUser,{preservePhoto:true});}
}
window.JoyfulnestGuestLanguage=applyLanguage;
window.JoyfulnestGuestTheme=next=>applyTheme(next);
function applyTheme(next){
  theme=next;localStorage.setItem("joyfulnest-theme",next);syncPersonalPreferences();
  const h=new Date().getHours();
  const resolved=next==="system"?(h<5||h>=19?"dark":"light"):(next==="dark"?"dark":"light");
  root.dataset.theme=resolved;
  root.dataset.jnUnifiedTheme=resolved==="dark"?"night":"daylight";
  const themeMeta=document.querySelector('meta[name="theme-color"]');
  if(themeMeta)themeMeta.content=resolved==="dark"?"#171C24":"#eee9df";
  themeToggles.forEach(toggle=>{
    const icon=toggle.querySelector(".theme-icon");
    const label=toggle.querySelector(".theme-label");
    if(icon){icon.innerHTML=resolved==="dark"?'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M19.07 4.93l-1.42 1.42m-11.3 11.3-1.42 1.42"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"/></svg>';}
    if(label)label.textContent=language==="my"?(resolved==="dark"?"အလင်း":"အမှောင်"):(resolved==="dark"?"Light mode":"Dark mode");
    toggle.setAttribute("aria-label",language==="my"?(resolved==="dark"?"အလင်းရောင်သို့ ပြောင်းရန်":"အမှောင်သို့ ပြောင်းရန်"):(resolved==="dark"?"Switch to light mode":"Switch to dark mode"));
  });
  try{window.dispatchEvent(new CustomEvent("jn-theme-change",{detail:{mode:next,resolved}}));}catch{}
}
languageButtons.forEach(btn=>btn.addEventListener("click",()=>applyLanguage(btn.dataset.language)));
themeToggles.forEach(toggle=>toggle.addEventListener("click",()=>applyTheme((root.dataset.theme||"light")==="dark"?"light":"dark")));
document.getElementById("showPassword").addEventListener("click",()=>{
  const field=document.getElementById("password");
  field.type=field.type==="password"?"text":"password";
});
// App-like browser mode: only a deliberate sign-in gesture may request fullscreen.
let jnAppFullscreenAttempted=false;
function jnAppFullscreenSupported(){
 return !navigator.standalone&&!matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches
   &&document.fullscreenEnabled===true&&typeof document.documentElement.requestFullscreen==="function";
}
function jnRequestAppFullscreen(event){
 if(jnAppFullscreenAttempted||!event.isTrusted||!jnAppFullscreenSupported()||document.fullscreenElement)return;
 if(navigator.userActivation&&!navigator.userActivation.isActive)return;
 jnAppFullscreenAttempted=true;
 try{Promise.resolve(document.documentElement.requestFullscreen()).catch(()=>{});}catch{}
}
const jnAppModeNotice=document.getElementById("jnAppModeNotice");
if(jnAppModeNotice)jnAppModeNotice.hidden=!jnAppFullscreenSupported();
document.getElementById("loginForm").addEventListener("submit",async event=>{
  event.preventDefault();
  jnRequestAppFullscreen(event);
  const form=event.currentTarget;
  const button=form.querySelector(".submit-button");
  const message=document.getElementById("formMessage");
  const originalLabel=translations[language].signIn;
  const email=form.elements.email.value.trim();
  const password=form.elements.password.value;
  message.textContent="";
  button.disabled=true;
  button.querySelector("[data-i18n]").textContent=translations[language].signingIn;
  try{
    const result=await window.JoyfulnestAPI.login({email,password});
    message.textContent=translations[language].loginSuccess;
    message.className="form-message show success";
    setTimeout(()=>{if(result.waiting){window.JoyfulnestRegistration.waiting();return}showDashboard(result.user,true);window.JoyfulnestRooms.restore();},450);
    form.reset();
  }catch(error){
    message.textContent=error.status===401||error.status===400
      ?translations[language].loginFailed:translations[language].loginError;
    message.className="form-message show error";
  }finally{
    button.disabled=false;
    button.querySelector("[data-i18n]").textContent=originalLabel;
  }
});
function homeText(en,my){return language==="my"?my:en;}
function albumLocalized(el,en,my){if(el){el.dataset.jnEn=en;el.dataset.jnMy=my;el.textContent=homeText(en,my);}}
function homeElement(id){return document.getElementById(id);}
function homeCanFinance(user){return ["owner","family_admin","parent","adult","admin"].includes(user?.role);}
let familyHomeLoad=0;
function renderFamilyHomeLanguage(){
 const draft=homeElement("homeQuickPostDraft");if(draft){draft.placeholder=homeText("What would you like to tell your family?","မိသားစုကို ဘာပြောချင်လဲ...");draft.setAttribute("aria-label",draft.placeholder);}
 document.querySelectorAll("[data-home-en]").forEach(el=>el.textContent=homeText(el.dataset.homeEn,el.dataset.homeMy));
 homeElement("familyHomeDate").textContent=new Intl.DateTimeFormat(language==="my"?"my-MM":"en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());
 const desktopDate=homeElement("jnDesktopGreetingDate");if(desktopDate)desktopDate.textContent=new Intl.DateTimeFormat(language==="my"?"my-MM":"en-US",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());
}
function homeMessage(host,message){host.replaceChildren();const p=document.createElement("p");p.className="family-home-muted";p.textContent=message;host.append(p);}
let presenceBusy=false,presenceLastInteraction=Date.now(),presenceLastPoll=0;
for(const event of ['pointerdown','keydown','touchstart'])document.addEventListener(event,()=>{presenceLastInteraction=Date.now()},{passive:true});
async function refreshMemberPresence(){const u=window.currentJoyfulnestUser,host=document.getElementById("familyHomeMembers");if(presenceBusy||!u||u.role==="guest"||document.hidden||document.getElementById("dashboard")?.hidden||!host||Date.now()-presenceLastPoll<30000)return;presenceBusy=true;presenceLastPoll=Date.now();try{const data=await window.JoyfulnestAPI.request("/family/presence",{method:"POST",body:{active:Date.now()-presenceLastInteraction<120000}});if(window.currentJoyfulnestUser?.familyId!==u.familyId||window.currentJoyfulnestUser?.id!==u.id)return;const active=new Set(data.activeUserIds);for(const row of host.querySelectorAll(".family-home-member")){const enabled=active.has(row.dataset.memberId);row.dataset.active=String(enabled);const dot=row.querySelector(".jn-presence-dot");if(dot)dot.hidden=!enabled;}}catch{}finally{presenceBusy=false}}
const memberPresenceTimer=setInterval(refreshMemberPresence,120000);
window.addEventListener("jn-session-expired",()=>{
 clearInterval(memberPresenceTimer);
 window.currentJoyfulnestUser=null;
 sendFamilyFinanceLogout();
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshMemberPresence()});
let homePhotoIdentity="";
async function loadFamilyHome(user,{preservePhoto=false}={}){
 const identity=user.familyId+":"+user.id+":"+user.role;
 const keepPhoto=preservePhoto&&identity===homePhotoIdentity&&!!homeElement("familyHomeFeatureArt").querySelector("img");
 homePhotoIdentity=identity;
 const seq=++familyHomeLoad;
 const quickDraft=homeElement("homeQuickPostDraft"),quickStatus=homeElement("homeQuickPostStatus");if(quickDraft.dataset.identity!==identity){quickDraft.value="";quickDraft.dataset.identity=identity;quickStatus.hidden=true;quickStatus.textContent="";}
 const privateAccess=user.role!=="guest";
 window.JoyfulnestGuestShortcuts?.();
 homeElement("familyHomePrivate").hidden=!privateAccess;
 homeElement("familyHomeRooms").hidden=!privateAccess;
 homeElement("familyHomeFinance").hidden=!homeCanFinance(user);
 homeElement("familyHomeFinanceSummary").hidden=!homeCanFinance(user);
 document.querySelectorAll("[data-private-home]").forEach(el=>el.hidden=!privateAccess);
 if(privateAccess)window.JoyfulnestRooms.loadHub();
 else for(const id of ["homeTodayEvents","homeUpcomingEvents","homeTonightMeal"])homeElement(id).replaceChildren();
 homeElement("openFamilySettings").hidden=user.role==="guest";
 homeElement("familyIdentityActions").hidden=user.role==="guest";homeElement("familyIdentityActions").open=false;homeElement("openMyProfile").disabled=user.role==="guest";homeElement("familyIdentityCount").textContent="";
 if(!keepPhoto){window.JoyfulnestEditorial.featureFallback();
 homeElement("familyHomeFeatureOpen").onclick=()=>showMemories();}
 window.JoyfulnestEditorial.agenda();
 window.JoyfulnestEditorial.members([]);
 homeElement("familyHomeFeatureLabel").textContent=homeText("MEMORIES","အမှတ်တရများ");
 homeElement("familyHomeFeatureTitle").textContent=homeText("Our family memories","မိသားစုအမှတ်တရများ");
 homeElement("familyHomeFeatureStory").textContent=homeText("Loading your collection…","အမှတ်တရများ ဖတ်နေသည်…");
 homeElement("familyHomeFeatureOpen").textContent=homeText("Explore memories","အမှတ်တရများကြည့်ရန်");
 const memberHost=homeElement("familyHomeMembers"),activity=homeElement("familyHomeActivity");
 homeMessage(memberHost,homeText("Loading family…","မိသားစုဝင်များ ဖတ်နေသည်…"));
 homeMessage(activity,homeText("Loading moments…","အမှတ်တရများ ဖတ်နေသည်…"));
 const today=new Date();const date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
 const [members,data]=await Promise.allSettled([window.JoyfulnestAPI.listFamilyMembers(),privateAccess?window.JoyfulnestAPI.getFamilyHome(date,{memoryFrame:true}):Promise.resolve(null)]);
 if(seq!==familyHomeLoad||window.currentJoyfulnestUser?.id!==user.id)return;
 if(members.status==="fulfilled"){
  window.JoyfulnestEditorial.members(members.value);
  homeElement("familyIdentityCount").textContent=homeText(members.value.length+" family member"+(members.value.length===1?"":"s"),"မိသားစုဝင် "+members.value.length+" ဦး");
  memberHost.replaceChildren();const memberActions=document.getElementById("familyHomeMemberActions");memberActions?.querySelectorAll(".jn-family-relationship-action").forEach(button=>button.remove());members.value.forEach(member=>{
   const row=document.createElement("div");row.className="family-home-member";row.dataset.memberId=member.id;
   const avatar=document.createElement("span");avatar.className="family-home-avatar";window.JoyfulnestSpace?.media(avatar,member.profilePhoto,(member.displayName||"?").trim().charAt(0));
   const name=document.createElement("span");name.textContent=member.displayName||"";
   const role=document.createElement("small");role.textContent=member.id===user.id?homeText("Me","မိမိ"):homeText("Relationship not set","တော်စပ်ပုံ မသတ်မှတ်ရသေးပါ");const trigger=document.createElement("button");trigger.type="button";trigger.className="jn-member-avatar-trigger";trigger.setAttribute("aria-label",member.displayName||"Family member");trigger.append(avatar);const dot=document.createElement("span");dot.className="jn-presence-dot";dot.hidden=true;trigger.append(dot);trigger.onclick=()=>{memberHost.querySelectorAll(".jn-member-popup").forEach(p=>{if(p.parentElement!==row)p.remove()});const old=row.querySelector(".jn-member-popup");if(old){old.remove();return}const popup=document.createElement("div");popup.className="jn-member-popup";popup.setAttribute("role","status");const heading=document.createElement("strong");heading.textContent=row.dataset.relationship||role.textContent;popup.append(heading);row.append(popup)};row.append(trigger,name,role);memberHost.append(row);
  });
  if(privateAccess)refreshMemberPresence();
  if(privateAccess)window.JoyfulnestAPI.request("/family/relations").then(rel=>{if(seq!==familyHomeLoad||window.currentJoyfulnestUser?.familyId!==user.familyId)return;const isMy=language==="my",names={parent:["Father","Mother","Parent","ဖေဖေ","မေမေ","မိဘ"],child:["Son","Daughter","Child","သား","သမီး","သားသမီး"],spouse:["Husband","Wife","Spouse","ခင်ပွန်း","ချစ်ဇနီး","အိမ်ထောင်ဖက်"],grandparent:["Grandfather","Grandmother","Grandparent","ဖိုးဖိုး","ဖွားဖွား","အဘိုးအဘွား"],grandchild:["Grandson","Granddaughter","Grandchild","မြေးသား","မြေးသမီး","မြေး"],sibling:["Brother","Sister","Sibling","အစ်ကို/ညီ","အစ်မ/ညီမ","မောင်နှမ"],aunt_uncle:["Uncle","Aunt","Aunt/Uncle","ဦးလေး","အဒေါ်","ဦးလေး/အဒေါ်"],niece_nephew:["Nephew","Niece","Niece/Nephew","တူ","တူမ","တူ/တူမ"],cousin:["Cousin","Cousin","Cousin","တစ်ဝမ်းကွဲ","တစ်ဝမ်းကွဲ","တစ်ဝမ်းကွဲ"],in_law:["In-law","In-law","In-law","အိမ်ထောင်ဘက်ဆွေမျိုး","အိမ်ထောင်ဘက်ဆွေမျိုး","အိမ်ထောင်ဘက်ဆွေမျိုး"]};const caption=p=>{if(p.customLabel)return p.customLabel;if(p.defaultLabel)return p.defaultLabel[isMy?"my":"en"];if(p.relation==="self")return isMy?"မိမိ":"Me";if(p.relation==="sibling"&&p.older!==null&&isMy&&["male","female"].includes(p.gender))return p.gender==="male"?(p.older?"အစ်ကို":"ညီ"):(p.older?"အစ်မ":"ညီမ");return names[p.relation]?.[(isMy?3:0)+(p.gender==="male"?0:p.gender==="female"?1:2)]||homeText("Relationship not set","တော်စပ်ပုံ မသတ်မှတ်ရသေးပါ")};
 const byUser=new Map(rel.people.map(p=>[p.userId,p]));const rows=memberHost.querySelectorAll(".family-home-member");members.value.forEach((m,i)=>{const p=byUser.get(m.id),row=rows[i];if(!p||!row)return;row.querySelector("small").textContent=caption(p);row.dataset.relationship=caption(p);const popup=row.querySelector(".jn-member-popup strong");if(popup)popup.textContent=caption(p);row.title=caption(p)});

 const treeButton=document.createElement("button");treeButton.type="button";treeButton.className="auth-secondary jn-family-relationship-action";treeButton.textContent=isMy?"မိသားစုပုံစံ":"Family tree";treeButton.onclick=()=>{
 const d=document.createElement("dialog");d.className="registration-dialog jn-visual-tree";const heading=document.createElement("div");heading.className="registration-heading";const title=document.createElement("h2");title.textContent=treeButton.textContent;title.id="jnVisualTreeTitle";d.setAttribute("aria-labelledby",title.id);const close=document.createElement("button");close.type="button";close.className="auth-secondary";close.textContent=isMy?"ပိတ်ရန်":"Close";close.onclick=()=>d.close();heading.append(title,close);
 const scroll=document.createElement("div");scroll.className="jn-tree-scroll";const chart=document.createElement("div");chart.className="jn-tree-chart";const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("aria-hidden","true");svg.classList.add("jn-tree-lines");chart.append(svg);scroll.append(chart);d.append(heading,scroll);
 const rank={grandparent:0,parent:1,self:2,spouse:2,sibling:2,child:3,grandchild:4};const groups=new Map();const nodes=new Map();for(const p of rel.people){const level=rank[p.relation]??5;if(!groups.has(level))groups.set(level,[]);groups.get(level).push(p);}
 for(const level of [...groups.keys()].sort((a,b)=>a-b)){const row=document.createElement("div");row.className="jn-tree-row";if(level===5){const section=document.createElement("p");section.className="jn-tree-unlinked";section.textContent=isMy?"အခြား / တော်စပ်မှု မသတ်မှတ်ရသေးသူများ":"Other / unlinked people";chart.append(section)}const priority=p=>p.id===rel.viewerId?0:p.relation==="spouse"?1:2;for(const p of groups.get(level).sort((a,b)=>priority(a)-priority(b))){const card=document.createElement("div");card.className="jn-tree-node";if(p.id===rel.viewerId)card.classList.add("is-viewer");const avatar=document.createElement("span");avatar.className="jn-tree-avatar";const index=members.value.findIndex(m=>m.id===p.userId),source=index>=0?rows[index]?.querySelector("img"):null;if(source){const img=document.createElement("img");img.src=source.currentSrc||source.src;img.alt="";img.onerror=()=>{avatar.textContent=p.displayName.trim().charAt(0)||"?"};avatar.append(img)}else avatar.textContent=p.displayName.trim().charAt(0)||"?";const name=document.createElement("strong");name.textContent=caption(p);const label=document.createElement("small");label.textContent=p.displayName;card.append(avatar,name,label);row.append(card);nodes.set(p.id,avatar)}chart.append(row)}
 const draw=()=>{const base=chart.getBoundingClientRect();svg.replaceChildren();svg.setAttribute("viewBox",`0 0 ${base.width} ${base.height}`);const point=id=>{const node=nodes.get(id);if(!node)return null;const r=node.getBoundingClientRect(),card=node.parentElement.getBoundingClientRect();return {x:r.left-base.left+r.width/2,y:r.top-base.top+r.height/2,top:r.top-base.top,bottom:card.bottom-base.top,left:r.left-base.left,right:r.right-base.left}};const path=(d,kind)=>{const line=document.createElementNS(ns,"path");line.setAttribute("d",d);line.classList.add(kind);svg.append(line)};const pairs=new Set(),parents=new Map();for(const e of rel.edges||[]){const a=point(e.person_id),b=point(e.related_person_id);if(!a||!b)continue;if(e.relation==="spouse"){const key=[e.person_id,e.related_person_id].sort().join(":");if(pairs.has(key))continue;pairs.add(key);const left=a.x<b.x?a:b,right=a.x<b.x?b:a;path(`M${left.right} ${left.y} H${right.left}`,"jn-tree-spouse")}else if(e.relation==="parent"){if(!parents.has(e.related_person_id))parents.set(e.related_person_id,[]);parents.get(e.related_person_id).push(e.person_id)}}for(const [child,ids] of parents){const c=point(child);if(!c)continue;const unique=[...new Set(ids)];const p=unique.map(point).filter(Boolean);if(p.length===2&&pairs.has(unique.slice().sort().join(":"))&&Math.abs(p[0].y-p[1].y)<2){const x=(p[0].x+p[1].x)/2,y=p[0].y,mid=(Math.max(p[0].bottom,p[1].bottom)+c.top)/2;path(`M${x} ${y} V${mid}`,"jn-tree-parent");path(`M${x} ${mid} H${c.x} V${c.top}`,"jn-tree-parent")}else for(const a of p){const mid=(a.bottom+c.top)/2;path(`M${a.x} ${a.bottom} V${mid} H${c.x} V${c.top}`,"jn-tree-parent")}}};const observer=new ResizeObserver(draw);d.addEventListener("close",()=>{observer.disconnect();d.remove();treeButton.focus()},{once:true});document.body.append(d);d.showModal();observer.observe(chart);requestAnimationFrame(draw);
 };memberActions?.prepend(treeButton);
 const manage=document.createElement("button");manage.type="button";manage.className="auth-secondary jn-family-relationship-action";manage.textContent=isMy?"မိသားစု တော်စပ်ပုံ":"Family relationships";manage.onclick=()=>{const d=document.createElement("dialog");d.className="registration-dialog";const title=document.createElement("h2");title.textContent=manage.textContent;d.append(title);const close=document.createElement("button");close.type="button";close.textContent=isMy?"ပိတ်ရန်":"Close";close.onclick=()=>d.close();d.append(close);for(const p of rel.people){if(p.id===rel.viewerId)continue;const card=document.createElement("div");card.className="registration-form family-setting-card";const name=document.createElement("strong");name.textContent=p.displayName+" · "+caption(p);const input=document.createElement("input");input.value=p.customLabel||"";input.placeholder=isMy?"စိတ်ကြိုက် အခေါ်အဝေါ်":"Personal nickname";input.maxLength=80;const save=document.createElement("button");save.type="button";save.textContent=isMy?"သိမ်းရန်":"Save label";const status=document.createElement("small");save.onclick=async()=>{save.disabled=true;try{await window.JoyfulnestAPI.request("/family/relations",{method:"PUT",body:{personId:p.id,label:input.value}});status.textContent=isMy?"သိမ်းပြီး":"Saved";p.customLabel=input.value.trim();name.textContent=p.displayName+" · "+caption(p);loadFamilyHome(user)}catch(e){status.textContent=e.message}finally{save.disabled=false}};card.append(name,input,save,status);if(["owner","family_admin"].includes(user.role)){const related=document.createElement("select"),relation=document.createElement("select");for(const q of rel.people.filter(q=>q.id!==p.id)){const o=document.createElement("option");o.value=q.id;o.textContent=q.displayName;related.append(o)}for(const k of Object.keys(names)){const o=document.createElement("option");o.value=k;o.textContent=names[k][isMy?5:2];relation.append(o)}const otherParent=document.createElement("select");otherParent.setAttribute("aria-label",isMy?"ဒုတိယမိဘ (ရွေးချယ်နိုင်သည်)":"Additional parent (optional)");const updateParents=()=>{otherParent.replaceChildren();const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent=isMy?"ဒုတိယမိဘ ရွေးရန် (မဖြစ်မနေ မဟုတ်ပါ)":"Select additional parent (optional)";otherParent.append(placeholder);const primary=relation.value==="parent"?p.id:related.value;const spouses=new Set((rel.edges||[]).filter(e=>e.relation==="spouse"&&(e.person_id===primary||e.related_person_id===primary)).map(e=>e.person_id===primary?e.related_person_id:e.person_id));for(const q of rel.people.filter(q=>q.id!==p.id&&q.id!==related.value).sort((a,b)=>Number(spouses.has(b.id))-Number(spouses.has(a.id)))){const o=document.createElement("option");o.value=q.id;o.textContent=q.displayName+(spouses.has(q.id)?(isMy?" · အကြံပြု":" · Suggested"):"");otherParent.append(o)}otherParent.hidden=!["child","parent"].includes(relation.value);};related.addEventListener("change",updateParents);relation.addEventListener("change",updateParents);updateParents();const link=document.createElement("button");link.type="button";link.textContent=isMy?"တော်စပ်ပုံ ချိတ်ရန်":"Set relationship to selected person";link.onclick=async()=>{link.disabled=true;try{await window.JoyfulnestAPI.request("/family/relations",{method:"PATCH",body:{personId:p.id,relatedPersonId:related.value,relation:relation.value,otherParentId:["child","parent"].includes(relation.value)?otherParent.value:""}});status.textContent=isMy?"ချိတ်ပြီး":"Linked";loadFamilyHome(user)}catch(e){status.textContent=e.message}finally{link.disabled=false}};card.append(related,relation,otherParent,link)}d.append(card)}document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal()};treeButton.after(manage);
 if(["owner","family_admin"].includes(user.role))for(const row of rows){const p=byUser.get(row.dataset.memberId);if(!p||row.dataset.memberId===user.id||p.customLabel||names[p.relation]||p.relation==="self")continue;const label=row.querySelector("small");const badge=document.createElement("button");badge.type="button";badge.className="home-relationship-badge";badge.textContent=homeText("+ Add relationship","+ တော်စပ်ပုံထည့်ရန်");badge.onclick=()=>manage.click();label.replaceWith(badge);}
 }).catch(()=>{});
  if(!members.value.length)homeMessage(memberHost,homeText("No active members.","မိသားစုဝင်မရှိသေးပါ။"));
 }else homeMessage(memberHost,homeText("Family directory is unavailable. Try again later.","မိသားစုစာရင်း ဖတ်၍မရပါ။"));
 if(!privateAccess)return;
 if(data.status!=="fulfilled"){homeElement("familyHomeFeatureStory").textContent=homeText("Memories could not be loaded. Open the archive to retry.","အမှတ်တရများ ဖတ်၍မရပါ။");homeMessage(activity,homeText("Recent activity is unavailable.","လတ်တလောအချက်အလက် မရရှိပါ။"));return;}
 window.JoyfulnestApprovedHome?.receiveHome(user,data.value);
 const featured=data.value.featured;
 if(featured){
  const memoryLabels={on_this_day:["ON THIS DAY","ယနေ့၏ အမှတ်တရ"],birthday:["HAPPY BIRTHDAY","ပျော်ရွှင်ဖွယ် မွေးနေ့ပါ"],anniversary:["HAPPY ANNIVERSARY","ပျော်ရွှင်ဖွယ် နှစ်ပတ်လည်နေ့ပါ"],new_album:["NEW ALBUM","အယ်လ်ဘမ်အသစ်"],new_photos:["NEW MEMORIES","အမှတ်တရအသစ်များ"],rediscover:["FROM OUR MEMORIES","အမှတ်တရဟောင်းများ"]};
  const memoryLabel=memoryLabels[featured.featuredLabel]||(featured.onThisDay?memoryLabels.on_this_day:["FEATURED MEMORY","အမှတ်တရအခန်း"]);
  homeElement("familyHomeFeatureLabel").textContent=homeText(...memoryLabel);
  homeElement("familyHomeFeatureTitle").textContent=featured.name;
  homeElement("familyHomeFeatureStory").textContent=[featured.momentDate?formatAlbumDate(featured.momentDate):"",featured.aboutNotes||"",featured.count+" memories"].filter(Boolean).join(" · ");
  if(featured.coverId){const art=homeElement("familyHomeFeatureArt"),existing=art.querySelector("img:not(.jn-cover-slide)");const photoKey=JSON.stringify([featured.coverId,featured.coverCrop||null]);if(!keepPhoto||existing?.dataset.photoKey!==photoKey){const img=document.createElement("img");img.dataset.photoKey=photoKey;img.alt="";img.src="/api/memories/"+encodeURIComponent(featured.coverId)+(featured.coverCrop?"/viewer":"/thumbnail");img.onerror=()=>{if(seq!==familyHomeLoad)return;if(!img.dataset.retried){img.dataset.retried="true";img.src="/api/memories/"+encodeURIComponent(featured.coverId)+"/content";}else window.JoyfulnestEditorial.featureFallback();};window.JoyfulnestCrop.image(img,featured.coverCrop);art.replaceChildren(img);}window.JoyfulnestDynamicCovers?.register(art,art.querySelector("img:not(.jn-cover-slide)"),featured.coverId,featured.coverPhotoIds||[]);window.JoyfulnestEditorial.featureLink(()=>showMemories({albumId:featured.id,year:familyAlbumYear(featured)}));}else window.JoyfulnestEditorial.featureFallback();
  homeElement("familyHomeFeatureOpen").textContent=homeText("Open album","အယ်လ်ဘမ်ဖွင့်ရန်");
  homeElement("familyHomeFeatureOpen").onclick=()=>showMemories({albumId:featured.id,year:familyAlbumYear(featured)});
 }else{window.JoyfulnestEditorial.featureFallback();homeElement("familyHomeFeatureStory").textContent=homeText("Start your collection by creating an album.","အယ်လ်ဘမ်တစ်ခု ဖန်တီးပြီး စတင်ပါ။");}
 renderHomeFeed(data.value.activity);
}
function renderHomeFeed(entries){
 window.JoyfulnestApprovedHome?.receiveActivity(window.currentJoyfulnestUser,entries);
 const activity=homeElement("familyHomeActivity"); activity.replaceChildren();
 for(const entry of (entries||[]).filter(item=>item.kind==="post").slice(0,4)){
  const row=document.createElement("button");row.type="button";row.className="family-home-activity";
  const info=document.createElement("span"),title=document.createElement("strong"),sub=document.createElement("small");
  title.textContent=entry.contributorName||homeText("Family member","မိသားစုဝင်");
  sub.textContent=formatFamilyHubPostDate(entry.createdAt);const meta=document.createElement("span");meta.className="home-feed-meta";meta.append(title,sub);const message=document.createElement("span");message.className="home-feed-message";message.textContent=entry.text||"";
  info.append(meta,message);const arrow=document.createElement("span");arrow.className="family-home-arrow";arrow.setAttribute("aria-hidden","true");row.append(info,arrow);
  row.onclick=()=>entry.kind==="post"?showFamilyHub():showMemories({albumId:entry.albumId||undefined,tab:entry.albumId?"albums":"all"});activity.append(row);
 }
 if(!activity.children.length)homeMessage(activity,homeText("No family posts yet.","မျှဝေမှု မရှိသေးပါ။"));
}


// Home feed receives the same account-scoped invalidation as Living Room.
// Refresh only the feed, not the header, cards or composer.
let homeFeedTimer,homeFeedBusy=false,homeFeedPending=false,homeFeedLastNotice="";
function queueHomeFeedRefresh(){
 clearTimeout(homeFeedTimer);
 const u=window.currentJoyfulnestUser;
 if(!u||u.role==="guest"||document.hidden||homeElement("dashboard").hidden||homeElement("familyHomeContent").hidden)return;
 homeFeedPending=true;
 homeFeedTimer=setTimeout(async()=>{
  if(homeFeedBusy)return;
  if(document.hidden||homeElement("dashboard").hidden||homeElement("familyHomeContent").hidden)return;
  const identity=hubIdentity(),version=familyHomeLoad;
  homeFeedPending=false;homeFeedBusy=true;
  try{const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");const data=await window.JoyfulnestAPI.getFamilyHome(date);if(identity===hubIdentity()&&version===familyHomeLoad&&!homeElement("dashboard").hidden&&!homeElement("familyHomeContent").hidden)renderHomeFeed(data.activity)}catch{}finally{homeFeedBusy=false;if(homeFeedPending)queueHomeFeedRefresh()}
 },300);
}
window.addEventListener("jn-live-hub",queueHomeFeedRefresh);
window.addEventListener("jn-hub-inbox",e=>{const n=e.detail?.find(n=>n.type==="family_post"&&n.familyId===window.currentJoyfulnestUser?.familyId);const key=n&&hubIdentity()+":"+n.id;if(key&&key!==homeFeedLastNotice){homeFeedLastNotice=key;queueHomeFeedRefresh()}});
window.addEventListener("online",queueHomeFeedRefresh);
document.addEventListener("visibilitychange",queueHomeFeedRefresh);
window.addEventListener("pageshow",queueHomeFeedRefresh);
let homeQuickPosting=false;
homeElement("homeQuickPost").addEventListener("submit",async event=>{
 event.preventDefault();const user=window.currentJoyfulnestUser,draft=homeElement("homeQuickPostDraft"),status=homeElement("homeQuickPostStatus"),button=event.currentTarget.querySelector("button"),body=draft.value.trim(),identity=hubIdentity();
 if(!user||user.role==="guest"||!body||homeQuickPosting)return;
 homeQuickPosting=true;button.disabled=true;status.hidden=false;status.textContent=homeText("Publishing…","တင်နေပါသည်…");
 try{await window.JoyfulnestAPI.createFamilyHubPost(body,"family");if(identity!==hubIdentity())return;if(draft.value.trim()===body)draft.value="";status.textContent=homeText("Posted to your family.","မိသားစုနှင့် မျှဝေပြီးပါပြီ။");await loadFamilyHome(user,{preservePhoto:true});}
 catch(error){if(identity===hubIdentity())status.textContent=homeText("Could not post. Please try again.","တင်၍မရပါ။ ထပ်ကြိုးစားပါ။");}
 finally{homeQuickPosting=false;button.disabled=false;}
});
function renderDashboard(user,{languageOnly=false}={}){
  renderFamilyHomeLanguage();
  document.getElementById("dashboardTitle").textContent=(language==="my"?"မင်္ဂလာပါ၊ ":"Welcome, ")+(user.displayName||"");
  document.getElementById("dashboardSubtitle").textContent=language==="my"?"Joyfulnest မိသားစုအိမ်မှ ကြိုဆိုပါတယ်။":"Welcome to your Joyfulnest family space.";
  document.getElementById("familyName").textContent=user.familyName||"Family";
  document.getElementById("familyNameInput").value=user.familyName||"";
  document.getElementById("hubFamilyName").textContent=user.familyName||"Family";
  document.getElementById("hubComposerName").textContent=user.displayName||"Share a moment";
  document.getElementById("hubComposerAvatar").textContent=(user.displayName||"J").trim().charAt(0).toUpperCase();
  document.getElementById("dashboardMemberName").textContent=user.displayName||"Member";
  document.getElementById("memberName").textContent=(user.role||"member").replaceAll("_"," ");
  const profileAvatar=document.getElementById("dashboardMemberAvatar");if(!profileAvatar.children.length)profileAvatar.textContent=(user.displayName||"J").trim().charAt(0).toUpperCase();
  document.getElementById("logoutButton").textContent=language==="my"?"ထွက်မည်":"Sign out";
  window.JoyfulnestSpace?.applyCopy();if(!languageOnly)window.JoyfulnestSpace?.apply();
}
function showDashboard(user,restoreRoute=false){
  if(!document.getElementById("familySettingsPage").hidden){for(const id of ["spacePhotoDialog","profilePhotoViewer"])if(document.getElementById(id)?.open)document.getElementById(id).close();}
  window.JoyfulnestRooms.hide();
  const inboxChanged=window.currentJoyfulnestUser?.id!==user.id||window.currentJoyfulnestUser?.familyId!==user.familyId||window.currentJoyfulnestUser?.role!==user.role;
  window.currentJoyfulnestUser=user;
  document.documentElement.dataset.jnRole=user?.role||"";
  if(inboxChanged){
    document.documentElement.removeAttribute("data-jn-home-ready");
    window.dispatchEvent(new Event("jn-session-change"));
  }
  if(!restoreRoute)window.JoyfulnestRooms.setURL("home");
  document.getElementById("publicContent").hidden=true;
  document.getElementById("loginPage").hidden=true;
  document.getElementById("familyHubPage").hidden=true;
  document.getElementById("memoriesPage").hidden=true;
  document.getElementById("dashboard").hidden=false;
  document.getElementById("familyFinancePage").hidden=true;
  document.getElementById("familySettingsPage").hidden=true;
  document.getElementById("dashboard").querySelectorAll(".dashboard-heading,.dashboard-family,.dashboard-section-heading,.dashboard-grid,.dashboard-note,.family-home-content").forEach(el=>el.hidden=false);
  renderDashboard(user);
  const appearanceReady=window.JoyfulnestSpace?.load();
  loadFamilyHome(user);
  return appearanceReady;
}

function formatFamilyHubPostDate(value){
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return "";
 try{
  const datePart=new Intl.DateTimeFormat(language==="my"?"my-MM":"en-US",{dateStyle:"medium"}).format(date);
  const timePart=new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",hour12:true}).format(date);
  return datePart+" · "+timePart;
 }catch(error){return date.toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short",hour12:true});}
}
const hubCommentDrafts=new Map();
window.addEventListener("jn-session-change",()=>hubCommentDrafts.clear());
function canDeleteHubContent(authorId){
 const u=window.currentJoyfulnestUser;
 return Boolean(u&&(["owner","admin","family_admin"].includes(u.role)||(authorId&&authorId===u.id)));
}
function contentTrashButton(label,action){
 const b=document.createElement("button");b.type="button";b.title=label;b.setAttribute("aria-label",label);
 b.style.cssText="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:8px;border:0;border-radius:10px;background:transparent;color:inherit;cursor:pointer;flex:none";
 b.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>';
 b.onclick=async e=>{e.stopPropagation();if(b.disabled)return;b.disabled=true;try{await action()}finally{b.disabled=false}};
 return b;
}
window.JoyfulnestContentDeletion={confirm:confirmContentDeletion,trashButton:contentTrashButton,identity:hubIdentity};
function attachHubInteractions(article,post){
 const tr=(en,my)=>language==="my"?my:en;
 const panel=document.createElement("section");
 const actions=document.createElement("div");
 actions.style.cssText="display:flex;gap:8px;flex-wrap:wrap";
 const button=(label)=>{const el=document.createElement("button");el.type="button";el.className="auth-secondary";el.textContent=label;return el};
 const heart=button("♡"),toggle=button(tr("Comments","မှတ်ချက်များ"));
 const detail=document.createElement("div");detail.hidden=true;
 const list=document.createElement("div");list.style.cssText="overflow-wrap:anywhere;white-space:pre-wrap";
 const form=document.createElement("form");form.style.cssText="display:flex;flex-wrap:wrap;gap:8px;align-items:center";
 const draft=document.createElement("textarea");draft.rows=2;draft.maxLength=2000;draft.placeholder=tr("Write a comment…","မှတ်ချက်ရေးရန်…");draft.setAttribute("aria-label",draft.placeholder);draft.style.cssText="flex:1;min-width:0;font:inherit;font-size:16px;color:inherit;background:transparent;border:1px solid currentColor;border-radius:10px;padding:8px";
 const send=button(tr("Send","ပို့ရန်"));send.type="submit";
 const status=document.createElement("small");status.setAttribute("role","status");
 form.append(draft,send);detail.append(list,form);actions.append(heart,toggle);panel.append(actions,detail,status);article.append(panel);
 let mine=false,busy=false,loaded=false,refreshPending=false;
 heart.disabled=true;
 const identity=hubIdentity(),draftKey=JSON.stringify([identity,post.id]);
 draft.value=hubCommentDrafts.get(draftKey)||"";
 if(draft.value){detail.hidden=false;}
 draft.addEventListener("input",()=>{if(identity===hubIdentity()){if(draft.value)hubCommentDrafts.set(draftKey,draft.value);else hubCommentDrafts.delete(draftKey)}});
 async function update(method="GET",body){
  if(busy){if(method==="GET")refreshPending=true;return false;}busy=true;heart.disabled=true;send.disabled=true;
  try{
   const data=await window.JoyfulnestAPI.request("/family/hub/interactions?postId="+encodeURIComponent(post.id),{method,...(body?{body}:{}),signal:globalThis.AbortSignal?.timeout?.(12000)});
   if(identity!==hubIdentity()||!article.isConnected)return false;
   loaded=true;mine=data.mine;heart.textContent=(mine?"♥ ":"♡ ")+data.count;heart.setAttribute("aria-pressed",String(mine));toggle.textContent=tr("Comments","မှတ်ချက်များ")+" ("+data.comments.length+")";
   const signature=JSON.stringify([data.canComment,data.comments]);if(list.dataset.signature!==signature){list.dataset.signature=signature;list.replaceChildren(...data.comments.map(c=>{const p=document.createElement("p");const name=document.createElement("strong");name.textContent=c.authorName+" · ";p.append(name,document.createTextNode(c.body));if(canDeleteHubContent(c.authorId)){p.append(contentTrashButton(tr("Delete comment","မှတ်ချက်ဖျက်ရန်"),async()=>{if(!await confirmContentDeletion(tr("Delete this comment?","ဤမှတ်ချက်ကို ဖျက်မည်လား။"))||identity!==hubIdentity())return;try{await window.JoyfulnestAPI.request("/family/hub/interactions?postId="+encodeURIComponent(post.id)+"&commentId="+encodeURIComponent(c.id),{method:"DELETE"});await update()}catch(e){status.textContent=tr("Could not delete comment.","မှတ်ချက်ဖျက်၍ မရပါ။")}}))}return p}));}
   status.textContent="";return true;
  }catch(e){status.textContent=tr("Could not load or save. Try again.","မအောင်မြင်ပါ။ ပြန်ကြိုးစားပါ။");return false}
  finally{busy=false;heart.disabled=!loaded;send.disabled=false;if(refreshPending){refreshPending=false;if(article.isConnected&&identity===hubIdentity())queueMicrotask(()=>panel.dispatchEvent(new Event("jn-refresh-interactions")));}}
 }
 heart.onclick=()=>update("PUT",{active:!mine});
 toggle.setAttribute("aria-expanded",String(!detail.hidden));toggle.onclick=()=>{detail.hidden=!detail.hidden;toggle.setAttribute("aria-expanded",String(!detail.hidden));if(!detail.hidden)void update()};
 form.onsubmit=async e=>{e.preventDefault();const body=draft.value.trim();if(body&&await update("POST",{body})&&draft.value.trim()===body){draft.value="";hubCommentDrafts.delete(draftKey)}};
 queueMicrotask(()=>{if(article.isConnected)void update()});
 const refresh=()=>{
  if(!article.isConnected||identity!==hubIdentity())return;
  if(document.hidden||!article.getClientRects().length||
     panel.contains(document.activeElement)||
     document.activeElement?.matches("textarea,input,[contenteditable=true]")||
     document.body.classList.contains("jn-keyboard-open")){
   panel.dataset.refreshPending="true";
   return;
  }
  delete panel.dataset.refreshPending;
  void update();
 };
 panel.addEventListener("jn-refresh-interactions",refresh);
 panel.classList.add("jn-hub-interactions");
}
window.JoyfulnestAttachHubInteractions=attachHubInteractions;

let hubInteractionLiveTimer;

function refreshVisibleHubInteractions(){
 if(!window.currentJoyfulnestUser)return;
 const hubPage=document.getElementById("familyHubPage");
 if(hubPage&&hubPage.hidden)return;
 if(document.hidden){
  document.querySelectorAll(".jn-hub-interactions").forEach(el=>{
   el.dataset.refreshPending="true";
  });
  return;
 }
 document.querySelectorAll(".jn-hub-interactions").forEach(el=>{
  const r=el.getBoundingClientRect();
  if(el.getClientRects().length&&r.bottom>0&&r.top<innerHeight)
   el.dispatchEvent(new Event("jn-refresh-interactions"));
  else
   el.dataset.refreshPending="true";
 });
}

window.addEventListener("jn-live-hub-interactions",()=>{
 clearTimeout(hubInteractionLiveTimer);
 hubInteractionLiveTimer=setTimeout(
  refreshVisibleHubInteractions,350
 );
});

function clearHubInteractionLiveTimer(){
 clearTimeout(hubInteractionLiveTimer);
 hubInteractionLiveTimer=null;
}

window.addEventListener(
 "jn-session-change",clearHubInteractionLiveTimer
);
window.addEventListener(
 "jn-session-expired",clearHubInteractionLiveTimer
);

let hubInteractionRecoveryTimer;

function recoverPendingHubInteractions(){
 clearTimeout(hubInteractionRecoveryTimer);
 hubInteractionRecoveryTimer=setTimeout(()=>{
  if(document.hidden||!window.currentJoyfulnestUser||
     document.body.classList.contains("jn-keyboard-open")||
     document.activeElement?.matches("textarea,input,[contenteditable=true]"))return;

  document.querySelectorAll(
   '.jn-hub-interactions[data-refresh-pending="true"]'
  ).forEach(el=>{
   const r=el.getBoundingClientRect();
   if(el.getClientRects().length&&r.bottom>0&&r.top<innerHeight)
    el.dispatchEvent(new Event("jn-refresh-interactions"));
  });
 },350);
}

document.addEventListener("focusout",recoverPendingHubInteractions);
document.addEventListener("visibilitychange",recoverPendingHubInteractions);
window.visualViewport?.addEventListener("resize",recoverPendingHubInteractions);
window.addEventListener("resize",recoverPendingHubInteractions);
document.addEventListener("scroll",recoverPendingHubInteractions,{capture:true,passive:true});

function clearHubInteractionRecovery(){
 clearTimeout(hubInteractionRecoveryTimer);
 document.querySelectorAll(
  '.jn-hub-interactions[data-refresh-pending="true"]'
 ).forEach(el=>delete el.dataset.refreshPending);
}

window.addEventListener("jn-session-change",clearHubInteractionRecovery);
window.addEventListener("jn-session-expired",clearHubInteractionRecovery);

let hubInteractionLastPoll=0;

function hubInteractionLiveHealthy(){
 const health=window.JoyfulnestHubLiveHealth;
 const u=window.currentJoyfulnestUser;
 return Boolean(
  health&&u?.id&&u?.familyId&&
  health.userId===u.id&&
  health.familyId===u.familyId&&
  health.role===u.role&&
  health.interactionCapability===true&&
  health.socket?.readyState===1&&
  navigator.onLine!==false&&
  Date.now()-health.pongAt<75000
 );
}

const hubInteractionTimer=setInterval(()=>{
 if(document.hidden||!window.currentJoyfulnestUser)return;
 const now=Date.now();
 const interval=hubInteractionLiveHealthy()?300000:20000;
 if(now-hubInteractionLastPoll<interval)return;
 hubInteractionLastPoll=now;
 refreshVisibleHubInteractions();
},20000);

window.addEventListener("jn-session-change",()=>{
 hubInteractionLastPoll=0;
 window.JoyfulnestHubLiveHealth=null;
});
window.addEventListener("jn-session-expired",()=>clearInterval(hubInteractionTimer));
window.addEventListener("focus",()=>{if(!document.hidden)document.querySelectorAll(".jn-hub-interactions").forEach(el=>{const r=el.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)el.dispatchEvent(new Event("jn-refresh-interactions"))})});
// Existing Living Room video card, now post-scoped and Drive-streamed.
const hubVideos=new Set();
let hubVideoObserver=null;
function releaseHubVideo(entry){
 if(!hubVideos.delete(entry))return;
 entry.video.pause();entry.video.removeAttribute("src");entry.video.load();
}
function createHubPostVideo(post,article){
 const video=document.createElement("video");video.controls=true;video.preload="none";video.playsInline=true;
 video.style.maxWidth="100%";video.style.maxHeight="420px";
 video.src="/api/family/hub/post-media?postId="+encodeURIComponent(post.id);
 const entry={video,who:hubIdentity(),attached:false};hubVideos.add(entry);
 video.addEventListener("error",()=>{
  if(!hubVideos.has(entry)||entry.who!==hubIdentity())return;
  let status=article.querySelector(".jn-hub-video-status");
  if(!status){status=document.createElement("small");status.className="jn-hub-video-status";status.setAttribute("role","status");video.after(status);}
  status.textContent=homeText("Video unavailable or unsupported on this device.","ဤစက်တွင် ဗီဒီယိုဖွင့်၍ မရပါ။");
 });
 if(!hubVideoObserver){
  hubVideoObserver=new MutationObserver(()=>{
   for(const item of hubVideos){
    if(item.who!==hubIdentity()||item.attached&&!item.video.isConnected){releaseHubVideo(item);continue;}
    if(item.video.isConnected)item.attached=true;
    if(document.getElementById("familyHubPage")?.hidden)item.video.pause();
   }
  });
  const feed=document.getElementById("hubFeed"),room=document.getElementById("familyHubPage");
  if(feed)hubVideoObserver.observe(feed,{childList:true,subtree:true});
  if(room)hubVideoObserver.observe(room,{attributes:true,attributeFilter:["hidden"]});
 }
 return video;
}
for(const name of ["jn-session-change","jn-session-expired","pagehide"])window.addEventListener(name,()=>{
 for(const entry of [...hubVideos])if(name!=="jn-session-change"||entry.who!==hubIdentity())releaseHubVideo(entry);
});
let productionPhotoUILoad=null;
async function ensureProductionPhotoUI(){
 if(location.origin!=="https://joyfulnest.life"||!["owner","family_admin","parent","child"].includes(window.currentJoyfulnestUser?.role))return null;
 if(window.JNPhotoV2UI?.mode==="production")return window.JNPhotoV2UI;
 productionPhotoUILoad||=import("/assets/js/v8/photo-ui-v2.production.mjs?v=jn-upload-err-20261226").then(m=>{if(window.JNPhotoV2UI?.mode!=="production"){const runtime=m.installProductionPhotoV2UI();if(runtime)window.JNPhotoV2UI=runtime;}}).catch(()=>{productionPhotoUILoad=null;});
 await productionPhotoUILoad;
 return window.JNPhotoV2UI?.mode==="production"?window.JNPhotoV2UI:null;
}
let hubMemberPhotoKey="",hubMemberPhotoMap=new Map(),hubMemberPhotoPromise=null;
function hubMemberPhotoUrl(authorId){
 if(!authorId)return null;
 const u=window.currentJoyfulnestUser;
 if(u?.id&&authorId===u.id){
  const mine=window.JoyfulnestSpace?.profilePhotoUrl?.();
  if(mine)return mine;
 }
 const key=hubIdentity();
 if(key&&key===hubMemberPhotoKey)return hubMemberPhotoMap.get(authorId)||null;
 return null;
}
function ensureHubMemberPhotos(){
 const key=hubIdentity(),u=window.currentJoyfulnestUser;
 if(!key||!u||u.role==="guest")return;
 if(hubMemberPhotoKey!==key){hubMemberPhotoKey=key;hubMemberPhotoMap=new Map();hubMemberPhotoPromise=null;}
 if(hubMemberPhotoPromise)return;
 hubMemberPhotoPromise=(window.JoyfulnestAPI?.listFamilyMembers?.()||Promise.resolve([])).then(list=>{
  if(hubIdentity()!==key||!Array.isArray(list))return;
  for(const m of list){if(m?.id&&m.profilePhoto)hubMemberPhotoMap.set(m.id,m.profilePhoto);}
  document.querySelectorAll("#hubFeed .hub-avatar[data-author-id]").forEach(el=>{
   const url=hubMemberPhotoUrl(el.dataset.authorId);
   if(url&&!el.querySelector("img"))window.JoyfulnestSpace?.media(el,url,el.dataset.initial||"J");
  });
 }).catch(()=>{hubMemberPhotoPromise=null;});
}
function renderFamilyHubPosts(posts,host=document.getElementById("hubFeed")){
 if(!host)return;
 host.replaceChildren();
 if(!posts.length){
  const empty=document.createElement("div");
  empty.className="hub-feed-empty";
  const title=document.createElement("strong");
  title.textContent=language==="my"?"မိသားစုရဲ့ ပထမဆုံးမျှဝေမှုကို စတင်လိုက်ပါ။":"Your family's first moment starts here.";
  const note=document.createElement("p");
  note.textContent=language==="my"?"မိသားစုဝင်များသာ မြင်နိုင်တဲ့ Post လေးတစ်ခု မျှဝေလိုက်ပါ။":"Share a post that only active members of your family can see.";
  empty.append(title,note);
  host.append(empty);
  return;
 }
 ensureHubMemberPhotos();
 posts.forEach(post=>{
  const article=document.createElement("article");
  article.className="hub-post";
  article.dataset.postId=post.id;
  const header=document.createElement("div");
  header.className="hub-post-header";
  const avatar=document.createElement("div");
  avatar.className="hub-avatar";
  const initial=(post.authorName||"J").trim().charAt(0).toUpperCase();
  avatar.dataset.authorId=post.authorId||"";
  avatar.dataset.initial=initial;
  const photoUrl=hubMemberPhotoUrl(post.authorId);
  if(window.JoyfulnestSpace?.media)window.JoyfulnestSpace.media(avatar,photoUrl,initial);
  else avatar.textContent=initial;
  const author=document.createElement("div");
  author.className="hub-post-author";
  const name=document.createElement("strong");
  name.textContent=post.authorName||"Family member";
  const date=document.createElement("small");
  date.textContent=formatFamilyHubPostDate(post.createdAt);
  author.append(name,date);
  const privacy=document.createElement("span");
  privacy.className="hub-post-privacy";
  privacy.textContent=post.audience==="guests"?(language==="my"?"မိသားစုနှင့် Guest များ":"Family & guests"):(language==="my"?"မိသားစုဝင်များသာ":"Family only");
  header.append(avatar,author,privacy);
  if(post.photoVersion!==2&&!post.photos?.some(p=>p.version===2)&&canDeleteHubContent(post.authorId)){
   const identity=hubIdentity();
   header.append(contentTrashButton(homeText("Delete post","ပို့စ်ဖျက်ရန်"),async()=>{
    if(!await confirmContentDeletion(homeText("Delete this post and its comments?","ဤပို့စ်နှင့် မှတ်ချက်များကို ဖျက်မည်လား။"))||identity!==hubIdentity())return;
    try{await window.JoyfulnestAPI.request("/family/hub/posts?postId="+encodeURIComponent(post.id),{method:"DELETE"});article.remove()}catch(e){alert(e.message)}
   }));
  }
  const text=document.createElement("p");
  text.className="hub-post-text";
  text.textContent=post.body;
  const footer=document.createElement("div");
  footer.className="hub-post-actions";
  const privateLabel=document.createElement("small");
  privateLabel.textContent=language==="my"?"သီးသန့် မိသားစု Feed":"Private family feed";
  footer.append(privateLabel);
  article.append(header,text);const deviceGrid=window.JNHubPhotos?.render(post);if(deviceGrid){article.append(deviceGrid);}else if(post.memoryId){const media=post.memoryType==="video"?createHubPostVideo(post,article):document.createElement("img");media.style.maxWidth="100%";media.style.maxHeight="420px";if(post.memoryType!=="video"){media.loading="lazy";media.alt="";media.src="/api/memories/"+encodeURIComponent(post.memoryId)+"/thumbnail";media.onerror=()=>{media.remove()}}const open=document.createElement("button");open.type="button";open.className="auth-secondary";open.textContent=homeText("Open memory","အမှတ်တရ ဖွင့်ရန်");open.onclick=async()=>{open.disabled=true;try{await window.JoyfulnestOpenSharedMemory(post.memoryId)}catch(e){open.textContent=e.message}finally{open.disabled=false}};if(post.memoryType!=="video"){media.style.cursor="pointer";media.onclick=()=>open.click()}article.append(media,open)}article.append(footer);
  if(post.photoVersion!==2&&!post.photos?.some(p=>p.version===2))attachHubInteractions(article,post);
  host.append(article);
 });
}
let hubVersion=0,hubTarget=null,hubSyncing=false,hubSignal="";
function hubIdentity(){
 const u=window.currentJoyfulnestUser;
 return u&&JSON.stringify([u.id,u.familyId||u.family_id,u.role]);
}
function mergeHubPosts(posts){
 const host=document.getElementById("hubFeed");
 const ids=new Set(Array.from(host.querySelectorAll("[data-post-id]"),el=>el.dataset.postId));
 const fresh=posts.filter(p=>p.id&&!ids.has(p.id));
 if(!fresh.length)return;
 const fragment=document.createDocumentFragment();
 renderFamilyHubPosts(fresh,fragment);
 if(!ids.size)host.replaceChildren();
 const documentScroll=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)").matches&&getComputedStyle(host).overflowY==="visible";
 const scroller=documentScroll?document.scrollingElement:host;
 const atTop=(scroller?.scrollTop||0)<=4;
 const viewportTop=documentScroll?0:host.getBoundingClientRect().top+host.clientTop;
 const anchor=!atTop&&Array.from(host.querySelectorAll("[data-post-id]")).find(el=>el.getBoundingClientRect().bottom>viewportTop);
 const before=anchor?.getBoundingClientRect().top;
 host.prepend(fragment);
 if(atTop){if(scroller&&!document.activeElement?.matches("textarea,input,[contenteditable=true]"))scroller.scrollTop=0;}
 else if(anchor&&scroller&&Number.isFinite(before))scroller.scrollTop+=anchor.getBoundingClientRect().top-before;
}
async function syncVisibleHub(items,mode="auto"){
 const u=window.currentJoyfulnestUser,identity=hubIdentity(),version=hubVersion;
 if(!u||u.role==="guest"||document.hidden||document.activeElement?.closest("#hubFeed textarea,#hubComposeEditor")||document.getElementById("familyHubPage").hidden||hubSyncing||document.getElementById("hubFeed").getAttribute("aria-busy")==="true")return false;
 const latest=items?.find(n=>n.type==="family_post"&&n.familyId===(u.familyId||u.family_id));
 if(items&&(!latest||hubSignal===latest.id))return;
 if(latest&&Array.from(document.querySelectorAll("#hubFeed [data-post-id]")).some(el=>el.dataset.postId===latest.resourceId)){hubSignal=latest.id;return}
 hubSyncing=true;
 try{
  const signal=globalThis.AbortSignal?.timeout?.(12000);
  const first=document.querySelector("#hubFeed [data-post-id]")?.dataset.postId;
  const cursor=mode==="check"&&first&&!hubTarget?"?after="+encodeURIComponent(first):"";
  const {posts}=await window.JoyfulnestAPI.request("/family/hub/posts"+cursor,{signal});
  if(version!==hubVersion||identity!==hubIdentity()||document.getElementById("familyHubPage").hidden)return;
  if(hubTarget&&mode!=="manual"){
   const index=posts.findIndex(p=>p.id===hubTarget);
   mergeHubPosts(index<0?posts:posts.slice(0,index));
  }else{
   hubTarget=null;
   mergeHubPosts(posts);
  }
  if(latest&&posts.some(p=>p.id===latest.resourceId))hubSignal=latest.id;
  hubSyncStatus(true);
  return true;
 }catch(error){if(version===hubVersion&&identity===hubIdentity())hubSyncStatus(false,error?.status);return false;}
 finally{hubSyncing=false}
}
// Notification delivery can lag, and the uploader never receives a self notification.
function hubSyncStatus(ok,status){
 const el=document.getElementById("hubSyncStatus");
 if(!el)return;
 if(status===401){
  el.textContent=homeText("Session expired","ဝင်ရောက်ထားမှု သက်တမ်းကုန်ဆုံးပါပြီ");
  return;
 }
 el.textContent=ok?"✓ "+new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"}):homeText("Retrying","ပြန်စစ်နေပါတယ်")+(status?" ("+status+")":"");
}
// Keep a channel only while the family feed is on screen.
// The account inbox connection also drives the visible Family Hub.
// Navigation, reconnect, and the author's other devices reconcile the feed.
function installHubLive(){
 const page=document.getElementById("familyHubPage");
 if(!page)return;
 let pending,expired=false;
 function catchUp(){
  clearTimeout(pending);
  if(expired||page.hidden||document.hidden||!window.currentJoyfulnestUser||window.currentJoyfulnestUser.role==="guest")return;
  pending=setTimeout(()=>{
   if(expired||page.hidden||document.hidden)return;
   if(hubSyncing||document.getElementById("hubFeed").getAttribute("aria-busy")==="true"){catchUp();return}
   void syncVisibleHub(null,"check");
  },300);
 }
 window.addEventListener("jn-session-expired",()=>{
  expired=true;
  clearTimeout(pending);
 });
 window.addEventListener("jn-live-hub",catchUp);
 window.addEventListener("online",catchUp);
 document.addEventListener("visibilitychange",catchUp);
 window.addEventListener("pageshow",catchUp);
}
installHubLive();
function installHubRefresh(){
 const page=document.getElementById("familyHubPage"),button=document.getElementById("hubRefresh");
 if(!page||!button)return;
 const hint=document.createElement("div");
 hint.setAttribute("role","status");
 hint.style.cssText="position:fixed;top:calc(env(safe-area-inset-top,0px) + 16px);left:50%;transform:translateX(-50%);padding:10px 20px;background:#203349eb;color:white;border:1px solid #ffffff55;border-radius:28px;box-shadow:0 6px 20px #0002;z-index:1500;pointer-events:none;white-space:nowrap";
 hint.hidden=true;page.append(hint);
 let start=null,ready=false,timer;
 function show(message){clearTimeout(timer);hint.textContent=message;hint.hidden=false}
 function reset(){start=null;ready=false;if(!button.disabled)hint.hidden=true}
 async function refresh(){
  if(button.disabled)return;
  button.disabled=true;
  show(homeText("Refreshing…","ပို့စ်များ ပြန်ယူနေပါတယ်…"));
  const ok=await syncVisibleHub(null,"manual");
  button.disabled=false;
  show(ok?homeText("Up to date","နောက်ဆုံးပို့စ်များ ပြထားပါတယ်"):homeText("Please try again","ထပ်စမ်းကြည့်ပါ"));
  timer=setTimeout(reset,1500);
 }
 button.onclick=refresh;
 page.addEventListener("touchstart",e=>{
  reset();
  if(button.disabled||e.touches.length!==1||e.target.closest("textarea,input,select,button,video,dialog,[contenteditable]"))return;
  if((document.scrollingElement?.scrollTop||0)>1)return;
  for(let el=e.target;el;el=el.parentElement)if(el.scrollTop>1)return;
  start=e.touches[0];
 },{passive:true});
 page.addEventListener("touchmove",e=>{
  if(!start)return;
  if(e.touches.length!==1)return reset();
  const dy=e.touches[0].clientY-start.clientY,dx=Math.abs(e.touches[0].clientX-start.clientX);
  if(dy<0||dx>Math.max(8,dy))return reset();
  if(e.cancelable)e.preventDefault();
  ready=dy>=72;
  if(dy>8)show(ready?homeText("Release to refresh","လွှတ်လိုက်ပါ"):homeText("Pull down to refresh","အောက်ကို ဆွဲပါ"));
 },{passive:false});
 page.addEventListener("touchcancel",reset);
 page.addEventListener("touchend",()=>{const trigger=ready;reset();if(trigger)refresh()});
}
installHubRefresh();
window.addEventListener("jn-hub-inbox",e=>syncVisibleHub(e.detail));

async function loadFamilyHubPosts(postId=null){
 const startingIdentity=hubIdentity();await ensureProductionPhotoUI();if(startingIdentity!==hubIdentity())return false;
 const version=++hubVersion,identity=hubIdentity();
 hubTarget=postId;hubSignal="";
 const host=document.getElementById("hubFeed");
 if(!host)return;
 host.setAttribute("aria-busy","true");
 host.replaceChildren();
 const loading=document.createElement("div");
 loading.className="hub-feed-loading";
 loading.textContent=language==="my"?"မိသားစု Post များကို ဖတ်ရှုနေပါသည်…":"Loading family posts…";
 host.append(loading);
 try{
  const posts=await window.JoyfulnestAPI.listFamilyHubPosts(postId,globalThis.AbortSignal?.timeout?.(15000));
  if(version!==hubVersion||identity!==hubIdentity())return false;
  renderFamilyHubPosts(posts);
  host.scrollTop=0;
  hubSyncStatus(true);
  if(postId){const target=Array.from(host.querySelectorAll('[data-post-id]')).find(el=>el.dataset.postId===postId);if(!target){host.textContent=homeText('This post is no longer available.','ဤပို့စ်ကို ကြည့်ရှု၍မရတော့ပါ။');return false;}target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'center'});target.style.outline='2px solid currentColor';setTimeout(()=>target.style.outline='',2500);return true;}
 }catch(error){
  if(version!==hubVersion||identity!==hubIdentity())return false;
  host.replaceChildren();
  const notice=document.createElement("div");
  notice.className="hub-feed-empty is-error";
  notice.textContent=error.status===401
   ?(language==="my"?"ပြန်လည်ဝင်ရောက်ရန် လိုအပ်ပါသည်။":"Please sign in again.")
   :(language==="my"?"Living Room ကို ယခုဖွင့်၍မရသေးပါ။ ပြန်ကြိုးစားပါ။":"Living Room could not be loaded. Please try again.");
  host.append(notice);
  return false;
 }finally{
  if(version===hubVersion)host.setAttribute("aria-busy","false");
 }
}

const FAMILY_FINANCE_ORIGIN="https://family-expense-portal-ui.pages.dev";
function sendFamilyFinanceContext(){
  const frame=document.getElementById("familyFinanceFrame");
  const user=window.currentJoyfulnestUser;
  if(!frame?.contentWindow||!user?.id)return;
  frame.contentWindow.postMessage({type:"JOYNEST_SESSION_CONTEXT",userId:String(user.id),familyId:String(user.familyId||user.family_id||"")},FAMILY_FINANCE_ORIGIN);
}
function sendFamilyFinanceLogout(){
  const frame=document.getElementById("familyFinanceFrame");
  if(frame?.contentWindow)frame.contentWindow.postMessage({type:"JOYNEST_LOGOUT"},FAMILY_FINANCE_ORIGIN);
}
const familyFinanceFrame=document.getElementById("familyFinanceFrame");
if(familyFinanceFrame&&!familyFinanceFrame.dataset.messageBound){
  familyFinanceFrame.addEventListener("load",sendFamilyFinanceContext);
  familyFinanceFrame.dataset.messageBound="true";
}
window.addEventListener("message",event=>{
  if(event.origin!==FAMILY_FINANCE_ORIGIN||event.source!==familyFinanceFrame?.contentWindow)return;
  if(event.data?.type==="SAYIN_EMBED_READY")sendFamilyFinanceContext();
});
function showFamilyFinance(){
  if(!homeCanFinance(window.currentJoyfulnestUser))return;
  window.JoyfulnestRooms.hide();window.JoyfulnestRooms.setURL("finance");
  document.getElementById("publicContent").hidden=true;
  document.getElementById("loginPage").hidden=true;
  document.getElementById("dashboard").hidden=true;
  document.getElementById("familyHubPage").hidden=true;
  document.getElementById("memoriesPage").hidden=true;
  const page=document.getElementById("familyFinancePage");
  page.hidden=false;
  const frame=document.getElementById("familyFinanceFrame");
  if(frame&&frame.dataset.loaded!=="true"){
    frame.src=frame.dataset.src;
    frame.dataset.loaded="true";
  }else{
    sendFamilyFinanceContext();
  }
}
function shareMemoryToHub(record){
 const d=document.createElement("dialog");d.className="registration-dialog";const h=document.createElement("h2");h.textContent=homeText("Share memory to Living Room","အမှတ်တရကို Living Room သို့ မျှဝေရန်");const form=document.createElement("form"),text=document.createElement("textarea"),audience=document.createElement("select"),submit=document.createElement("button"),close=document.createElement("button"),status=document.createElement("p");text.required=true;text.maxLength=5000;text.value=record.caption||"";text.placeholder=homeText("Write a post…","စာရေးရန်…");for(const [k,n] of [["family",homeText("Primary family only","အဓိကမိသားစုသာ")],["guests",homeText("Family & guests","မိသားစုနှင့် Guest")]]){const o=document.createElement("option");o.value=k;o.textContent=n;audience.append(o)}submit.type="submit";submit.textContent=homeText("Post to Living Room","Living Room သို့ တင်ရန်");close.type="button";close.textContent=homeText("Cancel","ပယ်ဖျက်ရန်");close.onclick=()=>d.close();form.append(text,audience,submit,status,close);d.append(h,form);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await window.JoyfulnestAPI.request("/family/hub/posts",{method:"POST",body:{body:text.value,audience:audience.value,memoryId:record.id}});status.textContent=homeText("Shared successfully.","မျှဝေပြီးပါပြီ။");submit.textContent=homeText("Posted","တင်ပြီး");void syncVisibleHub();}catch(e){status.textContent=e.message;submit.disabled=false}};
}
function mountMemoryConversation(record, host){
 if(host._memoryConversationId===record?.id)return;
 host._disposeMemoryConversation?.();host._memoryConversationId=record?.id;host.replaceChildren();if(!record?.id)return;
 const d=document.createElement("section");d.className="jn-memory-inline";
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const title=el("h2",homeText("Memory conversation","အမှတ်တရ စကားဝိုင်း")),close=el("button",homeText("Close","ပိတ်ရန်")),heart=el("button","♡"),list=el("section"),form=el("form"),input=el("textarea"),send=el("button",homeText("Comment","မှတ်ချက်ပေးရန်")),reply=el("p"),status=el("p");close.type=heart.type="button";send.type="submit";input.maxLength=2000;input.required=true;input.placeholder=homeText("Write a comment…","မှတ်ချက် ရေးရန်…");let parentId=null;const clear=el("button",homeText("Cancel reply","ပြန်စာ ပယ်ဖျက်ရန်"));clear.type="button";clear.hidden=true;clear.onclick=()=>{parentId=null;reply.textContent="";clear.hidden=true};form.append(reply,clear,input,send);d.append(title,heart,list,form,status);host.append(d);heart.disabled=send.disabled=true;
 list.className="jn-comment-scroll";list.tabIndex=0;const path="/family/memory-interactions/"+encodeURIComponent(record.id);let busy=false,mine=false,disposed=false,loading=false,pending=false,last="";async function load(){if(disposed)return;if(loading){pending=true;return;}loading=true;try{const data=await window.JoyfulnestAPI.request(path,{cache:"no-store"});if(disposed||!d.isConnected)return;mine=Boolean(data?.mine);heart.textContent=(mine?"♥":"♡")+" "+(data?.count??0);heart.disabled=!data?.canReact;form.hidden=!data?.canComment;const comments=Array.isArray(data?.comments)?data.comments:[];const signature=JSON.stringify(comments);if(signature===last)return;last=signature;const scroll=list.scrollTop;list.replaceChildren();const names=new Map(comments.map(c=>[c.id,c.authorName]));for(const c of comments){const item=el("article");item.className="jn-memory-comment";const author=el("strong",c.authorName),body=el("p",c.body);item.append(author);if(c.parentId)item.append(el("small",homeText("Reply to ","ပြန်စာ — ")+(names.get(c.parentId)||homeText("earlier comment","အရင်မှတ်ချက်"))));item.append(body);if(data?.canComment){const b=el("button",homeText("Reply","ပြန်စာ"));b.type="button";b.onclick=()=>{parentId=c.id;reply.textContent=homeText("Reply to ","ပြန်စာ — ")+c.authorName;clear.hidden=false;input.focus()};item.append(b)}list.append(item)}if(!comments.length)list.append(el("p",homeText("No comments yet.","မှတ်ချက် မရှိသေးပါ။")));list.scrollTop=scroll;}finally{loading=false;if(pending&&!busy){pending=false;queueMicrotask(refresh)}}}
 async function mutate(method,body){if(busy||disposed)return;busy=true;send.disabled=heart.disabled=true;try{while(loading&&!disposed)await new Promise(resolve=>setTimeout(resolve,50));if(disposed)return;await window.JoyfulnestAPI.request(path,{method,body});if(method==="POST"){input.value="";clear.click()}await load();status.textContent=""}catch(e){status.textContent=e.message;heart.disabled=true}finally{busy=false;send.disabled=false;if(pending){pending=false;refresh()}}}
 heart.onclick=()=>mutate("PUT",{active:!mine});form.onsubmit=e=>{e.preventDefault();mutate("POST",{body:input.value,parentId})};const refresh=()=>{if(disposed)return;if(busy||loading){pending=true;return;}if(!document.hidden)load().then(()=>{send.disabled=false;status.textContent="";}).catch(e=>{status.textContent=e.message;heart.disabled=send.disabled=true;});};let liveTimer;const onLive=e=>{if(e.detail!=="all"&&e.detail!=="memories")return;clearTimeout(liveTimer);liveTimer=setTimeout(refresh,350);};function dispose(){disposed=true;clearTimeout(liveTimer);window.removeEventListener("jn-live-room",onLive);document.removeEventListener("visibilitychange",refresh);}host._disposeMemoryConversation=dispose;window.addEventListener("jn-live-room",onLive);document.addEventListener("visibilitychange",refresh);refresh();
}
window.JoyfulnestMountMemoryConversation=mountMemoryConversation;
window.loadApprovedMemories=loadApprovedMemories;
function showFamilyHub(postId=null){
  if(!window.currentJoyfulnestUser||window.currentJoyfulnestUser.role==="guest")return;
  window.JoyfulnestRooms.hide();window.JoyfulnestRooms.setURL("notes");
  document.getElementById("publicContent").hidden=true;
  document.getElementById("loginPage").hidden=true;
  document.getElementById("dashboard").hidden=true;
  document.getElementById("memoriesPage").hidden=true;
  document.getElementById("familyFinancePage").hidden=true;
  document.getElementById("familyHubPage").hidden=false;
  document.getElementById("hubFamilyName").textContent=window.currentJoyfulnestUser.familyName||"Family";
  document.getElementById("hubComposerName").textContent=window.currentJoyfulnestUser.displayName||"Share a moment";
  document.getElementById("hubComposerAvatar").textContent=(window.currentJoyfulnestUser.displayName||"J").trim().charAt(0).toUpperCase();window.JoyfulnestSpace?.apply();
  return loadFamilyHubPosts(typeof postId==='string'?postId:null);
}
window.JoyfulnestNotificationRouter={async open(n){if(n.type==='family_post'&&n.resourceId){const user=window.currentJoyfulnestUser;if(!user||user.role==='guest'||(n.familyId&&n.familyId!==(user.familyId||user.family_id)))throw Error(homeText('This post is not available in your current family.','လက်ရှိမိသားစုတွင် ဤပို့စ်ကို ကြည့်၍မရပါ။'));return await showFamilyHub(n.resourceId)===true;}if(n.type==='memory_upload'&&n.albumId){const user=window.currentJoyfulnestUser;if(!user||user.role==='guest'||n.familyId!==(user.familyId||user.family_id))throw Error(homeText('This album is not available in your current family.','လက်ရှိမိသားစုတွင် ဤအယ်လ်ဘမ်ကို ကြည့်၍မရပါ။'));await showMemories({albumId:n.albumId});return activeMemoryAlbumId===n.albumId&&!document.getElementById("memoryAlbumDetailInline").hidden;}if(n.actionRequired){window.openFamilySettings?.('invitations');return true;}return false;}};
let memoryIntelligenceAccess=false;
async function showMemories(target={}){
  const user=window.currentJoyfulnestUser;
  if(!user||user.role==="guest")return;
  if(!window.JNMemoriesApp?.open&&document.readyState==="loading"){
    await new Promise(resolve=>document.addEventListener("DOMContentLoaded",resolve,{once:true}));
  }
  if(window.JNMemoriesApp?.open){
    refreshDriveConnectionStatus();
    return await window.JNMemoriesApp.open(target);
  }
  window.JoyfulnestRooms.hide();if(!target.restore)window.JoyfulnestRooms.setURL("memories");
  const selected=["albums","all","videos"].includes(target.tab)?target.tab:"albums";
  manusAlbumSelectedYear=target.year||"all";manusAlbumSearchValue="";
  const search=document.getElementById("manusAlbumSearch");if(search)search.value="";
  document.getElementById("memorySearchResults").hidden=true;
  document.getElementById("memoryAlbumsOverview")?.classList.remove("is-memory-searching");
  document.getElementById("publicContent").hidden=true;
  document.getElementById("loginPage").hidden=true;
  document.getElementById("dashboard").hidden=true;
  document.getElementById("familyHubPage").hidden=true;
  document.getElementById("familyFinancePage").hidden=true;
  document.getElementById("memoryAlbumsGallery")?.classList.add("is-collection-loading");
  document.getElementById("memoryAlbumDetailInline").hidden=true;
  document.getElementById("memoriesPage").hidden=false;
  document.getElementById("memoriesFamilyName").textContent=window.currentJoyfulnestUser.familyName||"Family";
  refreshDriveConnectionStatus();

  document.querySelectorAll("[data-memory-tab]").forEach(tab=>{
    const active=tab.dataset.memoryTab===selected;
    tab.classList.toggle("is-active",active);
    tab.setAttribute("aria-selected",String(active));
  });
  document.querySelectorAll("[data-memory-panel]").forEach(panel=>{
    const active=panel.dataset.memoryPanel===selected;
    panel.hidden=!active;
    panel.style.setProperty("display",active?"":"none","important");
  });
  document.getElementById("memoryAlbumDetailInline").hidden=true;
  document.getElementById("memoryAlbumsOverview").hidden=false;
  document.getElementById("memoryAlbumsHeading").hidden=false;
  window.JoyfulnestSpace?.apply();window.JoyfulnestSpace?.applyCopy();
  memoryIntelligenceAccess=false;
  const [access]=await Promise.all([window.JoyfulnestAPI.request("/memories/metadata-access").catch(()=>({enabled:false})),loadApprovedMemories()]);
  if(window.currentJoyfulnestUser?.id===user.id)memoryIntelligenceAccess=access?.enabled===true;
  if(window.currentJoyfulnestUser?.id===user.id&&!document.getElementById("memoriesPage").hidden&&target.albumId)openUploadedMemoryAlbum(target.albumId);
}
document.querySelectorAll("[data-open-memories]").forEach(card=>{
  card.addEventListener("click",showMemories);
  card.addEventListener("keydown",event=>{if(card.tagName!=="BUTTON"&&(event.key==="Enter"||event.key===" ")){event.preventDefault();showMemories();}});
});
document.getElementById("backFromMemories").addEventListener("click",()=>{
  if(window.currentJoyfulnestUser)showDashboard(window.currentJoyfulnestUser);
});
document.querySelectorAll("[data-memory-tab]").forEach(tab=>{
  tab.addEventListener("click",()=>{
    const selected=tab.dataset.memoryTab;
    window.JoyfulnestRooms.setURL(selected==="albums"?"memories":"memories/"+selected);
    document.querySelectorAll("[data-memory-tab]").forEach(item=>{
      const active=item===tab;
      item.classList.toggle("is-active",active);
      item.setAttribute("aria-selected",String(active));
    });
    document.querySelectorAll("[data-memory-panel]").forEach(panel=>{
      const active=panel.dataset.memoryPanel===selected;
      panel.hidden=!active;
      panel.style.setProperty("display",active?"":"none","important");
    });
    if(selected==="albums"){
      const overview=document.getElementById("memoryAlbumsOverview");
      const heading=document.getElementById("memoryAlbumsHeading");
      const detail=document.getElementById("memoryAlbumDetailInline");
      const book=document.getElementById("memory-book-modal");
      if(overview)overview.hidden=false;
      if(heading)heading.hidden=false;
      if(detail)detail.hidden=true;
      if(book)book.hidden=true;
      activeMemoryAlbumId=null;activeMemoryAlbum=null;activeMemoryAlbumItems=[];
    }
    requestAnimationFrame(()=>{
      const target=selected==="all"?document.getElementById("approvedMemoryGallery")
        :selected==="videos"?document.getElementById("memoryVideosGallery")
        :!document.getElementById("memory-book-modal")?.hidden?document.getElementById("memoryBookFlipbook")
        :!document.getElementById("memoryAlbumDetailInline")?.hidden?document.getElementById("memoryAlbumStory"):document.getElementById("memoryAlbumsGallery");
      if(target)setupMobileMemoryScrollFocus(target);
    });
  });
});
async function loadMemoryAlbums(){
  const select=document.getElementById("memoryAlbumSelect");
  if(!select)return;
  const locked=!!window.JNPhotoV2UI?.memory?.locked;
  const currentBefore=select.value;
  const currentOptionBefore=currentBefore&&[...select.options].find(o=>o.value===currentBefore);
  const currentAlbumIdBefore=currentOptionBefore?.dataset?.albumId||memoryComposerAlbum?.id||"";
  try{
    const result=await window.JoyfulnestAPI.request("/memory-albums");
    const current=locked?currentBefore:select.value;
    select.replaceChildren();
    const createOption=document.createElement("option");
    createOption.value="__new__";createOption.textContent=homeText("+ Create a new album","+ အယ်လ်ဘမ်အသစ် ဖန်တီးရန်");
    select.append(createOption);
    (result.albums||[]).forEach(album=>{
      const option=document.createElement("option");option.value=album.name;option.dataset.albumId=album.id;option.textContent=album.name;select.append(option);
    });
    if(current&&[...select.options].some(option=>option.value===current))select.value=current;
    else if(locked&&current&&current!=="__new__"){
      const fallbackOption=document.createElement("option");
      fallbackOption.value=current;if(currentAlbumIdBefore)fallbackOption.dataset.albumId=currentAlbumIdBefore;fallbackOption.textContent=current;
      select.append(fallbackOption);select.value=current;
    }
    else if((result.albums||[]).length)select.value=result.albums[0].name;
    else select.value="__new__";
    if(locked)select.disabled=true;
    document.getElementById("newMemoryAlbumName").hidden=select.value!=="__new__";
  }catch(error){
    const status=document.getElementById("memoryUploadStatus");
    status.textContent=error.message||"Albums could not be loaded.";
  }
}
// All tab photo-grid density control. Album detail intentionally remains a single-column story feed.
(function setupMemoryGridControl(){
 const gallery=document.getElementById("approvedMemoryGallery");
 const controls=[...document.querySelectorAll("[data-memory-grid]")];
 if(!gallery||!controls.length)return;
 let columns=Number(localStorage.getItem("joyfulnest-memory-grid-v2")||3);
 if(![1,2,3].includes(columns))columns=2;
 const apply=()=>{
  gallery.dataset.gridColumns=String(columns);
  /* Inline important declaration wins over the legacy one-column mobile rule. */
  gallery.style.setProperty("grid-template-columns","repeat("+columns+",minmax(0,1fr))");
  controls.forEach(button=>{const active=Number(button.dataset.memoryGrid)===columns;button.classList.toggle("is-active",active);button.setAttribute("aria-pressed",String(active));});
  requestAnimationFrame(()=>setupMobileMemoryScrollFocus(gallery));
 };
 controls.forEach(button=>button.addEventListener("click",()=>{columns=Number(button.dataset.memoryGrid);localStorage.setItem("joyfulnest-memory-grid-v2",String(columns));apply();}));
 apply();
})();
document.getElementById("memoryAlbumSelect").addEventListener("change",event=>{
  const isNew=event.target.value==="__new__";
  document.getElementById("newMemoryAlbumName").hidden=!isNew;
  if(isNew)document.getElementById("newMemoryAlbumName").focus();
});
const memoryComposer=document.getElementById("memoryUploadNote");
// Mount outside transformed room containers so fixed positioning uses the viewport.
if(memoryComposer)document.body.appendChild(memoryComposer);
const memoryComposerDialog=memoryComposer.querySelector(".memory-composer-dialog");
let memoryComposerReturnFocus=null;
let memoryComposerAlbum=null;
let pausedUploadForOwnerReview=null;
function clearMemoryReviewJump(){
 document.getElementById("jnMemoryOwnerReviewJump")?.remove();
 document.getElementById("memoryUploadStatus")?.classList.remove("is-review-pending");
}
function setMemoryPendingReviewUI(status,message,{allowJump=true,editorStatus=null}={}){
 clearMemoryReviewJump();
 status.textContent=message;
 status.classList.add("is-review-pending");
 if(allowJump&&window.currentJoyfulnestUser?.role==="owner"&&typeof window.openFamilySettings==="function"){
  const jump=document.createElement("button");
  jump.id="jnMemoryOwnerReviewJump";jump.type="button";jump.className="memory-owner-review-jump";
  jump.textContent=homeText("Open Owner Review","ပိုင်ရှင် စစ်ဆေးရန် ဖွင့်မည်");
  jump.onclick=()=>{
   if(editorStatus){window.JoyfulnestPauseUploadForOwnerReview?.("memory");return;}
   window.JoyfulnestPauseUploadForOwnerReview?.("memory");
  };
  const actions=document.getElementById("memoryUploadActions");
  const shareButton=document.getElementById("uploadMemoryNow");
  if(!editorStatus&&actions&&shareButton)actions.insertBefore(jump,shareButton);
  else if(!editorStatus&&actions)actions.append(jump);
  else status.after(jump);
 }
 status.scrollIntoView?.({block:"nearest",behavior:"smooth"});
}
window.JoyfulnestPauseUploadForOwnerReview=(source="memory")=>{
 const who=hubIdentity();
 if(!who||typeof window.openFamilySettings!=="function")return false;
 if(source==="living"){
  pausedUploadForOwnerReview={source:"living",who,locked:!!window.JNHubPhotos?.has?.()};
  window.openFamilySettings("owner-review");
  return true;
 }
 const albumSelect=document.getElementById("memoryAlbumSelect");
 const selectedOption=albumSelect?.value&&albumSelect.value!=="__new__"?[...albumSelect.options].find(o=>o.value===albumSelect.value):null;
 pausedUploadForOwnerReview={
  source:"memory",
  who,
  origin:memoryComposer.dataset.origin||"memories",
  albumId:memoryComposerAlbum?.id||selectedOption?.dataset?.albumId||null,
  albumName:memoryComposerAlbum?.name||albumSelect?.value||"",
  locked:!!window.JNPhotoV2UI?.memory?.locked
 };
 memoryComposer.style.removeProperty("transition");
 memoryComposer.style.removeProperty("opacity");
 memoryComposer.hidden=true;
 document.body.classList.remove("memory-composer-open");
 window.openFamilySettings("owner-review");
 return true;
};
window.JoyfulnestHasPausedUpload=()=>{
 if(!pausedUploadForOwnerReview)return null;
 const who=hubIdentity();
 if(!who||pausedUploadForOwnerReview.who!==who){pausedUploadForOwnerReview=null;return null;}
 if(pausedUploadForOwnerReview.source==="living"){
  return window.JNHubPhotos?.has?.()?pausedUploadForOwnerReview:null;
 }
 return (memoryDrafts.length>0||window.JNPhotoV2UI?.memory?.locked)?pausedUploadForOwnerReview:null;
};
window.JoyfulnestReturnToPendingUpload=()=>{
 const paused=window.JoyfulnestHasPausedUpload();
 if(!paused)return false;
 if(paused.source==="living"){
  void showFamilyHub();
  const ed=document.getElementById("hubComposeEditor");
  if(ed)ed.hidden=false;
  window.JNHubPhotos?.notifyReviewComplete?.();
  ed?.scrollIntoView?.({block:"nearest",behavior:"smooth"});
  return true;
 }
 if(paused.origin==="home"&&window.currentJoyfulnestUser&&typeof showDashboard==="function"){
  showDashboard(window.currentJoyfulnestUser,true);
 }else{
  void showMemories({restore:true});
 }
 const reopened=resumeLockedMemoryComposer();
 if(!reopened){
  memoryComposer.style.removeProperty("transition");
  memoryComposer.style.removeProperty("opacity");
  memoryComposer.hidden=false;
  document.body.classList.add("memory-composer-open");
 }
 clearMemoryReviewJump();
 const status=document.getElementById("memoryUploadStatus");
 if(status){
  status.textContent=homeText(
   "Owner Review complete. Tap Share memory to publish your approved photos.",
   "ပိုင်ရှင် စစ်ဆေးမှု ပြီးပါပြီ။ ခွင့်ပြုပြီးသော ဓာတ်ပုံများကို တင်ရန် အမှတ်တရ မျှဝေရန် ကို နှိပ်ပါ။"
  );
  status.classList.add("is-review-pending");
 }
 document.getElementById("uploadMemoryNow")?.focus?.();
 return true;
};
function setMemoryComposerContext(album){
 const row=memoryComposer.querySelector(".memory-composer-album"), context=document.getElementById("memoryComposerAlbumContext");
 row.hidden=Boolean(album);context.hidden=!album;context.textContent=album?.name||"";
 memoryComposer.classList.toggle("is-album-context",Boolean(album));
}
function resumeLockedMemoryComposer(){
 if(!window.JNPhotoV2UI?.memory.locked)return false;
 memoryComposerReturnFocus=document.activeElement;
 memoryComposer.style.removeProperty("transition");
 memoryComposer.style.removeProperty("opacity");
 memoryComposer.hidden=false;document.body.classList.add("memory-composer-open");
 const select=document.getElementById("memoryAlbumSelect");if(select)select.disabled=true;
 memoryComposerDialog.focus();return true;
}
async function openAlbumMemoryComposer(album){
 if(!album?.id||document.getElementById("uploadMemoryNow").disabled)return;
 if(resumeLockedMemoryComposer())return;
 memoryComposerAlbum=album;setMemoryComposerContext(album);
 memoryComposerReturnFocus=document.activeElement;
 memoryComposer.hidden=false;document.body.classList.add("memory-composer-open");
 const select=document.getElementById("memoryAlbumSelect");select.disabled=true;
 const status=document.getElementById("memoryUploadStatus");
 resetMemoryDrafts();
 clearMemoryReviewJump();
 status.textContent="";
 await loadMemoryAlbums();
 if(memoryComposerAlbum!==album)return;
 select.value=album.name;document.getElementById("newMemoryAlbumName").hidden=true;
 if(select.value!==album.name){status.textContent=homeText("Album could not be selected. Close and retry.","အယ်လ်ဘမ် ရွေးချယ်၍မရပါ။ ပြန်စမ်းပါ။");}
 memoryComposerDialog.focus();refreshDriveConnectionStatus();
}
function closeMemoryComposer(){
  if(document.getElementById("uploadMemoryNow").disabled)return;
  if(window.JNPhotoV2UI?.memory.busy)return;
  const fromHome=memoryComposer.dataset.origin==="home";
  if(window.JNPhotoV2UI?.memory.locked){
    document.getElementById("memoryUploadStatus").textContent=homeText("Upload may already be saved. Reopen Add memory to retry the original draft.","သိမ်းပြီး ဖြစ်နိုင်ပါသည်။ အမှတ်တရ ထည့်ရန်ကို ပြန်ဖွင့်ပြီး မူလအတိုင်း ပြန်တင်ပါ။");
    memoryComposer.hidden=true;memoryComposer.dataset.origin="";document.body.classList.remove("memory-composer-open");
    if(fromHome&&window.currentJoyfulnestUser&&typeof showDashboard==="function"){
      const memPage=document.getElementById("memoriesPage");if(memPage)memPage.hidden=true;
      showDashboard(window.currentJoyfulnestUser);
      if(location.hash!=="#family/home")try{history.replaceState(null,"","#family/home");}catch{}
    }else if(memoryComposerReturnFocus?.isConnected)memoryComposerReturnFocus.focus();
    return;
  }
  const finish=()=>{
    memoryComposerAlbum=null;setMemoryComposerContext(null);document.getElementById("memoryAlbumSelect").disabled=false;
    memoryComposer.hidden=true;
    memoryComposer.style.removeProperty("transition");
    memoryComposer.style.removeProperty("opacity");
    memoryComposer.dataset.origin="";
    document.body.classList.remove("memory-composer-open");
    if(fromHome&&window.currentJoyfulnestUser&&typeof showDashboard==="function"){
      const memPage=document.getElementById("memoriesPage");if(memPage)memPage.hidden=true;
      showDashboard(window.currentJoyfulnestUser);
      if(location.hash!=="#family/home")try{history.replaceState(null,"","#family/home");}catch{}
    }else if(memoryComposerReturnFocus?.isConnected){
      memoryComposerReturnFocus.focus();
    }
  };
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){finish();return;}
  memoryComposer.style.transition="opacity 170ms cubic-bezier(.22,1,.36,1)";
  memoryComposer.style.opacity="0";
  setTimeout(finish,170);
}
function openMemoryComposerWithOrigin(origin="memories"){
  if(document.getElementById("uploadMemoryNow").disabled||resumeLockedMemoryComposer())return false;
  memoryComposerAlbum=null;setMemoryComposerContext(null);document.getElementById("memoryAlbumSelect").disabled=false;
  memoryComposerReturnFocus=document.activeElement;
  memoryComposer.dataset.origin=origin==="home"?"home":"memories";
  memoryComposer.style.removeProperty("transition");
  memoryComposer.style.removeProperty("opacity");
  memoryComposer.hidden=false;
  document.body.classList.add("memory-composer-open");
  clearMemoryReviewJump();
  document.getElementById("memoryUploadStatus").textContent="";
  resetMemoryDrafts();
  memoryComposerDialog.focus();
  loadMemoryAlbums();
  refreshDriveConnectionStatus();
  return true;
}
document.getElementById("openMemoryUpload").addEventListener("click",()=>openMemoryComposerWithOrigin("memories"));
window.showAlbumEditor=showAlbumEditor;
window.openMemoryComposerForAlbum=(album)=>{
  if(!album||document.getElementById("uploadMemoryNow").disabled||resumeLockedMemoryComposer())return false;
  memoryComposerAlbum=album;setMemoryComposerContext(album);
  const sel=document.getElementById("memoryAlbumSelect");
  if(sel){sel.value=album.id;sel.disabled=true;}
  memoryComposerReturnFocus=document.activeElement;
  memoryComposer.dataset.origin="memories";
  memoryComposer.style.removeProperty("transition");
  memoryComposer.style.removeProperty("opacity");
  memoryComposer.hidden=false;
  document.body.classList.add("memory-composer-open");
  clearMemoryReviewJump();
  document.getElementById("memoryUploadStatus").textContent="";
  resetMemoryDrafts();
  memoryComposerDialog.focus();
  loadMemoryAlbums();
  refreshDriveConnectionStatus();
  return true;
};
window.JoyfulnestOpenAddMemory=(options={})=>{
  const origin=options.origin==="home"?"home":"memories";
  const upload=document.getElementById("openMemoryUpload");
  if(upload&&!upload.hidden&&!document.getElementById("uploadMemoryNow").disabled){
    if(openMemoryComposerWithOrigin(origin))return true;
  }
  showAlbumEditor(null,{origin});
  return true;
};
document.getElementById("closeMemoryUpload").addEventListener("click",closeMemoryComposer);
memoryComposer.addEventListener("click",event=>{
  if(event.target===memoryComposer)closeMemoryComposer();
});
document.addEventListener("keydown",event=>{
  if(memoryComposer.hidden)return;
  if(event.key==="Escape"){event.preventDefault();closeMemoryComposer();}
});

async function updateMemoryRecord(id, patch){
 const response=await fetch("/api/memories/"+encodeURIComponent(id),{method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(patch)});
 const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not update memory.");return result;
}
function albumDeletionBlocker(album){
 if(!album)return "";
 if(album.hasPendingUploads)return homeText("Uploads are pending. Finish or recover them before deleting.","ဓာတ်ပုံတင်ခြင်း မပြီးသေးပါ။ အရင်ပြီးစီးအောင် လုပ်ပါ။");
 if(album.hasOtherContributors&&!["owner","admin","family_admin"].includes(window.currentJoyfulnestUser?.role))return homeText("Other family members contributed to this album. Only an owner or admin can delete it.","အခြားမိသားစုဝင်များလည်း ပုံထည့်ထားသဖြင့် Owner သို့မဟုတ် Admin သာ ဖျက်နိုင်ပါသည်။");
 return "";
}
function canDeleteOwnedMemory(ownerId){
 const u=window.currentJoyfulnestUser;
 return Boolean(u&&u.role!=="guest"&&(["owner","admin","family_admin"].includes(u.role)||(ownerId&&ownerId===u.id)));
}
function confirmContentDeletion(message){
 return new Promise(resolve=>{
  const dialog=document.createElement("dialog");
  dialog.setAttribute("aria-label",homeText("Confirm deletion","ဖျက်ရန် အတည်ပြုပါ"));
  dialog.className="jn-content-delete-dialog";
  dialog.style.cssText="position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 32px));box-sizing:border-box;padding:24px;border:1px solid rgba(150,150,150,.35);border-radius:22px;background:color-mix(in srgb, Canvas 94%, transparent);color:CanvasText;backdrop-filter:blur(24px) saturate(130%);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 20px 80px rgba(0,0,0,.25);font:inherit;";
  dialog.style.colorScheme=getComputedStyle(document.documentElement).colorScheme;
  const heading=document.createElement("h3");heading.textContent=homeText("Delete permanently?","အပြီးတိုင် ဖျက်မည်လား။");
  const body=document.createElement("p");body.textContent=message;
  const actions=document.createElement("div");actions.style.cssText="display:flex;justify-content:flex-end;gap:12px;margin-top:24px";
  const cancel=document.createElement("button"),remove=document.createElement("button");
  cancel.type=remove.type="button";cancel.className=remove.className="auth-secondary";
  cancel.textContent=homeText("Cancel","မလုပ်တော့ပါ");remove.textContent=homeText("Delete","ဖျက်ရန်");
  remove.style.cssText="background:#b42318;color:white;border-color:#b42318";
  let accepted=false;cancel.onclick=()=>dialog.close();remove.onclick=()=>{accepted=true;dialog.close();};
  dialog.addEventListener("close",()=>{dialog.remove();resolve(accepted);},{once:true});
  actions.append(cancel,remove);dialog.append(heading,body,actions);document.body.append(dialog);dialog.showModal();cancel.focus();
 });
}
async function deleteMemoryRecord(id,albumId){
 const identity=hubIdentity();
 if(!await confirmContentDeletion(homeText("Delete this photo or video from Joyfulnest and its connected Google Drive?","ဤဓာတ်ပုံ သို့မဟုတ် ဗီဒီယိုကို Joyfulnest နှင့် Google Drive မှ ဖျက်မည်လား။"))||identity!==hubIdentity())return false;
 const response=await fetch("/api/memories/"+encodeURIComponent(id),{method:"DELETE",credentials:"same-origin"});
 const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not queue deletion.");
 // Remove the accepted deletion from the current gallery before any network refresh.
 const gallery=document.getElementById("approvedMemoryGallery");
 gallery?._memoryItemsById?.delete(id);
 for(const [key,items] of gallery?._memoryGroups||[])gallery._memoryGroups.set(key,items.filter(item=>item.id!==id));
 activeMemoryAlbumItems=activeMemoryAlbumItems.filter(item=>item.id!==id);
 if(activeMemoryAlbumId)renderMemoryAlbumDetailPhotos();
 await loadApprovedMemories({fresh:true});
 return true;
}
function addMemoryActions(card,item,albums){
 const actions=document.createElement("div");actions.className="memory-item-actions";
 const captionBtn=document.createElement("button");captionBtn.type="button";captionBtn.textContent="Edit caption";
 captionBtn.addEventListener("click",async e=>{e.stopPropagation();const value=prompt("Edit caption (leave blank to clear):",item.caption||"");if(value===null)return;try{await updateMemoryRecord(item.id,{caption:value});await loadApprovedMemories();if(item.albumId&&activeMemoryAlbumId===item.albumId)openUploadedMemoryAlbum(item.albumId);}catch(err){alert(err.message);}});
 const moveBtn=document.createElement("button");moveBtn.type="button";moveBtn.textContent="Move album";
 moveBtn.addEventListener("click",async e=>{e.stopPropagation();const choices=albums.map((a,i)=>(i+1)+". "+a.name).join("\n");if(!albums.length){alert("Create an album first.");return;}const answer=prompt("Move to which album? Enter its number:\n"+choices);if(answer===null)return;const index=Number(answer)-1;if(!Number.isInteger(index)||!albums[index]){alert("Invalid album selection.");return;}try{await updateMemoryRecord(item.id,{albumId:albums[index].id});await loadApprovedMemories();if(activeMemoryAlbumId===item.albumId||activeMemoryAlbumId===albums[index].id)openUploadedMemoryAlbum(activeMemoryAlbumId);}catch(err){alert(err.message);}});
 const deleteBtn=contentTrashButton(homeText("Delete photo or video","ဓာတ်ပုံ သို့မဟုတ် ဗီဒီယို ဖျက်ရန်"),async()=>{try{await deleteMemoryRecord(item.id,item.albumId);}catch(err){alert(err.message);}});deleteBtn.classList.add("memory-delete-action");
 actions.append(captionBtn,moveBtn);if(canDeleteOwnedMemory(item.contributorId))actions.append(deleteBtn);card.append(actions);
}
function originalMemoryMessage(status){
 const messages={
 trashed:["Original is in Google Drive Trash. Restore it from Drive.","မူရင်းဖိုင် Google Drive အမှိုက်ပုံးထဲတွင် ရှိပါသည်။ ပြန်ယူနိုင်ပါသည်။"],
 original_unavailable:["Original file unavailable. It may have been deleted or access removed.","မူရင်းဖိုင် မရနိုင်ပါ။ ဖျက်ထားခြင်း သို့မဟုတ် ဝင်ရောက်ခွင့် မရှိခြင်း ဖြစ်နိုင်ပါသည်။"],
 reconnect_required:["The original Drive needs reconnecting in Family Settings.","မူလ Drive ကို Family Settings တွင် ပြန်ချိတ်ရန် လိုအပ်ပါသည်။"],
 access_unavailable:["Original access could not be verified. Please try again later.","မူရင်းဖိုင် ဝင်ရောက်ခွင့်ကို မစစ်ဆေးနိုင်သေးပါ။"],
 temporarily_unavailable:["Original status temporarily unavailable.","မူရင်းဖိုင် အခြေအနေ ယာယီစစ်ဆေးမရပါ။"]};
 return messages[status]?storageT(...messages[status]):"";
}
function memoryMediaPreview(item,alt){
 const wrap=document.createElement("div");
 wrap.className="memory-media-preview"+(item.mediaType==="video"?" is-video":"");
 const url="/api/memories/"+encodeURIComponent(item.id);
 const contentUrl=item.contentUrl||url+"/content";
 const thumbnailUrl=item.thumbnailUrl||url+"/thumbnail";
 const makeVideoPoster=()=>{
  if(wrap.dataset.posterStarted||item.mediaType!=="video")return;
  wrap.dataset.posterStarted="1";
  const video=document.createElement("video");video.muted=true;video.playsInline=true;video.preload="auto";
  video.setAttribute("aria-hidden","true");video.tabIndex=-1;
  Object.assign(video.style,{position:"absolute",width:"1px",height:"1px",opacity:"0",pointerEvents:"none",left:"-9999px"});
  let captured=false;
  const captureFrame=()=>{
   if(captured||video.readyState<2)return;
   const width=video.videoWidth,height=video.videoHeight;if(!width||!height)return;
   captured=true;
   try{
    const scale=Math.min(1,1280/Math.max(width,height)),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
    const context=canvas.getContext("2d",{alpha:false});if(!context)throw new Error("Canvas unavailable");
    context.drawImage(video,0,0,canvas.width,canvas.height);
    encodeMemoryThumbnail(canvas).then(async blob=>{
     if(!blob){wrap.classList.add("is-missing");return;}
     const localUrl=URL.createObjectURL(blob);
     const poster=document.createElement("img");poster.alt=alt||item.fileName||"Family video";poster.loading="lazy";poster.decoding="async";poster.src=localUrl;
     const old=wrap.querySelector("img");if(old)old.replaceWith(poster);else{wrap.classList.remove("is-missing");wrap.replaceChildren(poster);}
     video.removeAttribute("src");video.load();video.remove();
     if(!item.thumbnailDriveFileId&&!item.thumbnailCacheAttempted){
      item.thumbnailCacheAttempted=true;
      const form=new FormData();form.append("thumbnail",blob,"thumbnail.jpg");
      try{
       const response=await fetch(url+"/thumbnail",{method:"POST",credentials:"same-origin",body:form});
       if(response.ok){const result=await response.json();if(result.thumbnailDriveFileId)item.thumbnailDriveFileId=result.thumbnailDriveFileId;}
      }catch(error){}
     }
    }).catch(()=>wrap.classList.add("is-missing"));
   }catch(error){wrap.classList.add("is-missing");}
  };
  video.addEventListener("loadedmetadata",()=>{
   try{
    const duration=Number.isFinite(video.duration)?video.duration:0;
    const target=duration>.2?Math.min(1,Math.max(.1,duration*.15)):0;
    if(target>0)video.currentTime=target;
    else captureFrame();
   }catch(error){captureFrame();}
  },{once:true});
  video.addEventListener("loadeddata",captureFrame,{once:true});
  video.addEventListener("seeked",captureFrame,{once:true});
  video.addEventListener("error",()=>{
   if(item.legacyContentUrl&&video.src!==item.legacyContentUrl){video.src=item.legacyContentUrl;return;}
   wrap.classList.add("is-missing");
  });
  video.src=contentUrl;wrap.append(video);
 };
 if(item.thumbnailUrl||item.thumbnailDriveFileId||item.mediaType!=="video"){
  const img=document.createElement("img");img.dataset.originalSrc=contentUrl;img.alt=alt||item.fileName||"Family memory";img.loading="lazy";img.decoding="async";img.fetchPriority="low";
  const sources=[url+"/thumbnail",...(item.mediaType==="video"?[]:[url+"/viewer"])];
  let next=0;
  img.onerror=()=>{if(next<sources.length){img.src=sources[next++];return;}if(item.mediaType==="video"){img.remove();wrap.classList.add("is-missing");wrap.append(storageText("small","Video","memory-preview-unavailable"));return;}wrap.classList.add("is-missing");img.remove();wrap.append(storageText("small",storageT("Preview unavailable","ပုံကြိုကြည့်ရန် မရနိုင်သေးပါ"),"memory-preview-unavailable"));};
  img.src=sources[next++];
  wrap.append(img);
 }else{
  wrap.classList.add("is-missing");wrap.innerHTML='<span class="memory-preview-symbol">▶</span><small>Video</small>';
  if("IntersectionObserver" in window){const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();makeVideoPoster();}},{rootMargin:"180px"});observer.observe(wrap);}else makeVideoPoster();
 }
 return wrap;
}
function isMemoryVideo(item){
 const type=String(item?.mediaType||item?.media_type||item?.mimeType||item?.mime_type||"").toLowerCase();
 const name=String(item?.fileName||item?.file_name||"").toLowerCase();
 return type==="video"||type.startsWith("video/")||/\.(mp4|mov|m4v|webm|ogv|3gp)$/i.test(name);
}
function createMemoryMediaCard(item,albums){
 const isVideo=isMemoryVideo(item);
 const card=document.createElement("article");card.className="memory-photo-card"+(isVideo?" memory-video-item":"");card.dataset.mediaId=item.id;if(!isVideo){card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label",item.caption||"Open photo");}
 const legacySource="/api/memories/"+encodeURIComponent(item.id)+"/content";
 const source=item.contentUrl||legacySource;
 const preview=memoryMediaPreview({...item,mediaType:isVideo?"video":"image"},item.fileName||"Family memory");
 preview.dataset.originalSrc=source;preview.dataset.fallbackSrc=item.legacyContentUrl||legacySource;card.append(preview);
 if(isVideo){
  const play=document.createElement("button");play.type="button";play.className="memory-video-play";play.setAttribute("aria-label","Play video");
  play.addEventListener("click",e=>{e.stopPropagation();const v=document.createElement("video");v.src=source;v.onerror=()=>{if(item.legacyContentUrl){v.src=item.legacyContentUrl;v.play().catch(()=>{});}};v.controls=true;v.autoplay=true;v.playsInline=true;v.preload="metadata";preview.replaceWith(v);v.play().catch(()=>{});});
  preview.append(play);
 }
 if(item.caption&&item.caption.trim()){const caption=document.createElement("div");caption.className="memory-item-caption-display memory-caption-overlay";fitMemoryTitle(caption,item.caption.trim(),12,14);caption.setAttribute("aria-label",item.caption.trim());preview.append(caption);}
 card._memoryIdentity=hubIdentity();card._memoryItem=item;return card;
}
function formatMemoryCaptureTime(value){
 const match=String(value||"").match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
 if(!match)return "";
 const h=Number(match[1]),m=Number(match[2]);if(h>23||m>59)return "";
 return String(h%12||12).padStart(2,"0")+":"+match[2]+" "+(h<12?"AM":"PM");
}
function formatAlbumDate(value){
 if(!value)return homeText("Date not set","ရက်စွဲမရှိ");
 const raw=String(value);
 const date=new Date(raw.length===10?raw+"T00:00:00":raw);
 if(Number.isNaN(date.getTime()))return raw.slice(0,10);
 try{return new Intl.DateTimeFormat(language==="my"?"my-MM":"en-US",{dateStyle:"long"}).format(date);}
 catch(error){return raw.slice(0,10);}
}
function memoryPhotoDateValue(item){
 return String(item?.photoDate||"").slice(0,10);
}
function memoryPhotoDateDisplay(item){
 return item?.photoDate?formatAlbumDate(item.photoDate):(item?.createdAt?"Added "+formatAlbumDate(item.createdAt):"");
}
const memoryBookFontCatalog=[{"id":"CherryUnicode--Cherry_Unicode","path":"CherryUnicode/Cherry_Unicode.ttf","group":"CherryUnicode","label":"Cherry_Unicode"},{"id":"Gantgaw--Gantgaw-Regular","path":"Gantgaw/Gantgaw-Regular.ttf","group":"Gantgaw","label":"Gantgaw-Regular"},{"id":"JasmineUnicode--Jasmine_Unicode","path":"JasmineUnicode/Jasmine_Unicode.ttf","group":"JasmineUnicode","label":"Jasmine_Unicode"},{"id":"KT_Unicode--KT_02","path":"KT_Unicode/KT_02.ttf","group":"KT_Unicode","label":"KT_02"},{"id":"KT_Unicode--KT_03","path":"KT_Unicode/KT_03.ttf","group":"KT_Unicode","label":"KT_03"},{"id":"MON3_Anonta--MON3Anonta1","path":"MON3_Anonta/MON3Anonta1.ttf","group":"MON3_Anonta","label":"MON3Anonta1"},{"id":"MasterpieceUniRound--MasterpieceUniRound","path":"MasterpieceUniRound/MasterpieceUniRound.ttf","group":"MasterpieceUniRound","label":"MasterpieceUniRound"},{"id":"Myanmar3--mm3-multi-os","path":"Myanmar3/mm3-multi-os.ttf","group":"Myanmar3","label":"mm3-multi-os"},{"id":"Myanmar3--mm3_05-Jan-2011","path":"Myanmar3/mm3_05-Jan-2011.ttf","group":"Myanmar3","label":"mm3_05-Jan-2011"},{"id":"Myanmar3--mm3h","path":"Myanmar3/mm3h.ttf","group":"Myanmar3","label":"mm3h"},{"id":"Myanmar3--mm3sh","path":"Myanmar3/mm3sh.ttf","group":"Myanmar3","label":"mm3sh"},{"id":"Myanmar3_PaOh--MM3_Paoh","path":"Myanmar3_PaOh/MM3_Paoh.ttf","group":"Myanmar3_PaOh","label":"MM3_Paoh"},{"id":"MyanmarAngoun--MyanmarAngoun","path":"MyanmarAngoun/MyanmarAngoun.ttf","group":"MyanmarAngoun","label":"MyanmarAngoun"},{"id":"MyanmarBlack--MyanmarBlack","path":"MyanmarBlack/MyanmarBlack.ttf","group":"MyanmarBlack","label":"MyanmarBlack"},{"id":"MyanmarCensus--myanmarcensus","path":"MyanmarCensus/myanmarcensus.ttf","group":"MyanmarCensus","label":"myanmarcensus"},{"id":"MyanmarGantGaw--MyanmarGantGaw","path":"MyanmarGantGaw/MyanmarGantGaw.ttf","group":"MyanmarGantGaw","label":"MyanmarGantGaw"},{"id":"MyanmarKhway--MyanmarKhway","path":"MyanmarKhway/MyanmarKhway.ttf","group":"MyanmarKhway","label":"MyanmarKhway"},{"id":"MyanmarKuttar--MyanmarKuttar","path":"MyanmarKuttar/MyanmarKuttar.ttf","group":"MyanmarKuttar","label":"MyanmarKuttar"},{"id":"MyanmarNayone--MyanmarNayone","path":"MyanmarNayone/MyanmarNayone.ttf","group":"MyanmarNayone","label":"MyanmarNayone"},{"id":"MyanmarNjaun--MyanmarNjaun","path":"MyanmarNjaun/MyanmarNjaun.ttf","group":"MyanmarNjaun","label":"MyanmarNjaun"},{"id":"MyanmarPaOhOne--MyanmarPaOhOne","path":"MyanmarPaOhOne/MyanmarPaOhOne.ttf","group":"MyanmarPaOhOne","label":"MyanmarPaOhOne"},{"id":"MyanmarPaOhRosemary--MIUI-Unicode","path":"MyanmarPaOhRosemary/MIUI Unicode.ttf","group":"MyanmarPaOhRosemary","label":"MIUI Unicode"},{"id":"MyanmarPauklay--MyanmarPauklay","path":"MyanmarPauklay/MyanmarPauklay.ttf","group":"MyanmarPauklay","label":"MyanmarPauklay"},{"id":"MyanmarPhetsot--MyanmarPhetsot","path":"MyanmarPhetsot/MyanmarPhetsot.ttf","group":"MyanmarPhetsot","label":"MyanmarPhetsot"},{"id":"MyanmarPixel--MyanmarPixel","path":"MyanmarPixel/MyanmarPixel.ttf","group":"MyanmarPixel","label":"MyanmarPixel"},{"id":"MyanmarPixel--MyanmarPixelSmooth","path":"MyanmarPixel/MyanmarPixelSmooth.ttf","group":"MyanmarPixel","label":"MyanmarPixelSmooth"},{"id":"MyanmarPonenyet--MyanmarPonenyet","path":"MyanmarPonenyet/MyanmarPonenyet.ttf","group":"MyanmarPonenyet","label":"MyanmarPonenyet"},{"id":"MyanmarPunk--Myanmar_Punk","path":"MyanmarPunk/Myanmar_Punk.ttf","group":"MyanmarPunk","label":"Myanmar_Punk"},{"id":"MyanmarRosemarry--Myanmar_Rosemarry","path":"MyanmarRosemarry/Myanmar_Rosemarry.ttf","group":"MyanmarRosemarry","label":"Myanmar_Rosemarry"},{"id":"MyanmarSabae--MyanmarSabae","path":"MyanmarSabae/MyanmarSabae.ttf","group":"MyanmarSabae","label":"MyanmarSabae"},{"id":"MyanmarSagar--MyanmarSagar","path":"MyanmarSagar/MyanmarSagar.ttf","group":"MyanmarSagar","label":"MyanmarSagar"},{"id":"MyanmarSansPro--MyanmarSansPro","path":"MyanmarSansPro/MyanmarSansPro.ttf","group":"MyanmarSansPro","label":"MyanmarSansPro"},{"id":"MyanmarSquare--MyanmarSquare","path":"MyanmarSquare/MyanmarSquare.ttf","group":"MyanmarSquare","label":"MyanmarSquare"},{"id":"MyanmarSquare--MyanmarSquareLight","path":"MyanmarSquare/MyanmarSquareLight.ttf","group":"MyanmarSquare","label":"MyanmarSquareLight"},{"id":"MyanmarTagu--MyanmarTagu","path":"MyanmarTagu/MyanmarTagu.ttf","group":"MyanmarTagu","label":"MyanmarTagu"},{"id":"MyanmarTaungyi--MyanmarTaungyi","path":"MyanmarTaungyi/MyanmarTaungyi.ttf","group":"MyanmarTaungyi","label":"MyanmarTaungyi"},{"id":"MyanmarText--mmrtext","path":"MyanmarText/mmrtext.ttf","group":"MyanmarText","label":"mmrtext"},{"id":"MyanmarText--mmrtextb","path":"MyanmarText/mmrtextb.ttf","group":"MyanmarText","label":"mmrtextb"},{"id":"MyanmarTextMelano--MyanmarTextMelano","path":"MyanmarTextMelano/MyanmarTextMelano.ttf","group":"MyanmarTextMelano","label":"MyanmarTextMelano"},{"id":"MyanmarThuriya--MyanmarThuriya","path":"MyanmarThuriya/MyanmarThuriya.ttf","group":"MyanmarThuriya","label":"MyanmarThuriya"},{"id":"MyanmarThuriya--MyanmarThuriya_volt","path":"MyanmarThuriya/MyanmarThuriya_volt.ttf","group":"MyanmarThuriya","label":"MyanmarThuriya_volt"},{"id":"MyanmarYinmar--MyanmarYinmar","path":"MyanmarYinmar/MyanmarYinmar.ttf","group":"MyanmarYinmar","label":"MyanmarYinmar"},{"id":"Namkhon--NK-Grand","path":"Namkhon/NK Grand.ttf","group":"Namkhon","label":"NK Grand"},{"id":"Namkhon--NK_SSmart2","path":"Namkhon/NK_SSmart2.ttf","group":"Namkhon","label":"NK_SSmart2"},{"id":"Namkhon--NK_SSmart3","path":"Namkhon/NK_SSmart3.ttf","group":"Namkhon","label":"NK_SSmart3"},{"id":"Namkhon--NK_SSmart4","path":"Namkhon/NK_SSmart4.ttf","group":"Namkhon","label":"NK_SSmart4"},{"id":"Namkhon--NamKhoneUnicode","path":"Namkhon/NamKhoneUnicode.ttf","group":"Namkhon","label":"NamKhoneUnicode"},{"id":"Namkhon--Namkhon_Web_pro","path":"Namkhon/Namkhon_Web_pro.ttf","group":"Namkhon","label":"Namkhon_Web_pro"},{"id":"NotoSansMyanmar--NotoSansMyanmar-Bold","path":"NotoSansMyanmar/NotoSansMyanmar-Bold.ttf","group":"NotoSansMyanmar","label":"NotoSansMyanmar-Bold"},{"id":"NotoSansMyanmar--NotoSansMyanmar-Regular","path":"NotoSansMyanmar/NotoSansMyanmar-Regular.ttf","group":"NotoSansMyanmar","label":"NotoSansMyanmar-Regular"},{"id":"NotoSansMyanmar--NotoSansMyanmarUI-Bold","path":"NotoSansMyanmar/NotoSansMyanmarUI-Bold.ttf","group":"NotoSansMyanmar","label":"NotoSansMyanmarUI-Bold"},{"id":"NotoSansMyanmar--NotoSansMyanmarUI-Regular","path":"NotoSansMyanmar/NotoSansMyanmarUI-Regular.ttf","group":"NotoSansMyanmar","label":"NotoSansMyanmarUI-Regular"},{"id":"NotoSansMyanmar--Notosan-Myanmar-UI-Bold","path":"NotoSansMyanmar/Notosan Myanmar UI Bold.ttf","group":"NotoSansMyanmar","label":"Notosan Myanmar UI Bold"},{"id":"Padauk--Padauk-Zawgyi","path":"Padauk/Padauk-Zawgyi.ttf","group":"Padauk","label":"Padauk-Zawgyi"},{"id":"Padauk--Padauk-bold","path":"Padauk/Padauk-bold.ttf","group":"Padauk","label":"Padauk-bold"},{"id":"Padauk--Padauk","path":"Padauk/Padauk.ttf","group":"Padauk","label":"Padauk"},{"id":"Padauk--padauk-book","path":"Padauk/padauk-book.ttf","group":"Padauk","label":"padauk-book"},{"id":"Padauk--padauk-bookbold","path":"Padauk/padauk-bookbold.ttf","group":"Padauk","label":"padauk-bookbold"},{"id":"PadaukGhost--PadaukGhost---","path":"PadaukGhost/PadaukGhostтАЛ.ttf","group":"PadaukGhost","label":"PadaukGhostтАЛ"},{"id":"PadaukGrandPro--PadaukGrandPro-v2","path":"PadaukGrandPro/PadaukGrandPro v2.ttf","group":"PadaukGrandPro","label":"PadaukGrandPro v2"},{"id":"PadaukKyaungchikote--Padauk-Kyaungchikote","path":"PadaukKyaungchikote/Padauk Kyaungchikote.ttf","group":"PadaukKyaungchikote","label":"Padauk Kyaungchikote"},{"id":"PadaukSagar--PadaukSagar","path":"PadaukSagar/PadaukSagar.ttf","group":"PadaukSagar","label":"PadaukSagar"},{"id":"PadaukSgaw--PadaukSgaw-Bold","path":"PadaukSgaw/PadaukSgaw-Bold.ttf","group":"PadaukSgaw","label":"PadaukSgaw-Bold"},{"id":"PadaukSgaw--PadaukSgaw-book","path":"PadaukSgaw/PadaukSgaw-book.ttf","group":"PadaukSgaw","label":"PadaukSgaw-book"},{"id":"PadaukSgaw--PadaukSgaw-bookbold","path":"PadaukSgaw/PadaukSgaw-bookbold.ttf","group":"PadaukSgaw","label":"PadaukSgaw-bookbold"},{"id":"PadaukSgaw--PadaukSgaw","path":"PadaukSgaw/PadaukSgaw.ttf","group":"PadaukSgaw","label":"PadaukSgaw"},{"id":"PangLong--PangLong_2011feb7","path":"PangLong/PangLong_2011feb7.ttf","group":"PangLong","label":"PangLong_2011feb7"},{"id":"PaohDragonApp--PaohDragonApp","path":"PaohDragonApp/PaohDragonApp.ttf","group":"PaohDragonApp","label":"PaohDragonApp"},{"id":"Parabaik--Parabaik20080421","path":"Parabaik/Parabaik20080421.ttf","group":"Parabaik","label":"Parabaik20080421"},{"id":"Parabaik--Parabaik_UTN11-3","path":"Parabaik/Parabaik_UTN11-3.ttf","group":"Parabaik","label":"Parabaik_UTN11-3"},{"id":"Pyidaungsu--pyidaungsu-1-2","path":"Pyidaungsu/pyidaungsu-1.2.ttf","group":"Pyidaungsu","label":"pyidaungsu-1.2"},{"id":"Pyidaungsu--pyidaungsu-1-3","path":"Pyidaungsu/pyidaungsu-1.3.ttf","group":"Pyidaungsu","label":"pyidaungsu-1.3"},{"id":"Pyidaungsu--pyidaungsu","path":"Pyidaungsu/pyidaungsu.ttf","group":"Pyidaungsu","label":"pyidaungsu"},{"id":"SamsungMyanmar--Samsung-Myanmar","path":"SamsungMyanmar/Samsung Myanmar.ttf","group":"SamsungMyanmar","label":"Samsung Myanmar"},{"id":"ShanUnicode--Shan-Unicode","path":"ShanUnicode/Shan Unicode.ttf","group":"ShanUnicode","label":"Shan Unicode"},{"id":"Thanlwin--ThanLwin","path":"Thanlwin/ThanLwin.ttf","group":"Thanlwin","label":"ThanLwin"},{"id":"Tharlon--TharLon","path":"Tharlon/TharLon.ttf","group":"Tharlon","label":"TharLon"},{"id":"WinUniInnwa--WinUniInnwa","path":"WinUniInnwa/WinUniInnwa.ttf","group":"WinUniInnwa","label":"WinUniInnwa"},{"id":"YoeYarOne--YoeYar-One-Bold","path":"YoeYarOne/YoeYar-One Bold.ttf","group":"YoeYarOne","label":"YoeYar-One Bold"},{"id":"YoeYarOne--YoeYar-One-Light","path":"YoeYarOne/YoeYar-One Light.ttf","group":"YoeYarOne","label":"YoeYar-One Light"},{"id":"YoeYarOne--YoeYar-One-Regular","path":"YoeYarOne/YoeYar-One Regular.ttf","group":"YoeYarOne","label":"YoeYar-One Regular"},{"id":"Yunghkio--Yunghkio","path":"Yunghkio/Yunghkio.ttf","group":"Yunghkio","label":"Yunghkio"}];
const memoryBookFontMap=new Map(memoryBookFontCatalog.map(font=>[font.id,font]));
const memoryBookDefaultFont="MasterpieceUniRound--MasterpieceUniRound";
let memoryBookFontFacesRegistered=false;
function memoryBookFontFamily(fontId){
 const font=memoryBookFontMap.get(fontId)||memoryBookFontMap.get(memoryBookDefaultFont);
 return "JNBook_"+font.id.replace(/[^A-Za-z0-9_-]/g,"_");
}
function registerMemoryBookFonts(){
 if(memoryBookFontFacesRegistered)return;
 const style=document.createElement("style");style.id="joyfulnest-memory-book-font-faces";
 style.textContent=memoryBookFontCatalog.map(font=>{
  const family=memoryBookFontFamily(font.id);
  const url="./assets/fonts/"+font.path.split("/").map(encodeURIComponent).join("/");
  return '@font-face{font-family:"'+family+'";src:url("'+url+'") format("truetype");font-style:normal;font-weight:100 900;font-display:swap}';
 }).join("\n");
 document.head.append(style);memoryBookFontFacesRegistered=true;
}
function memoryBookFontStack(fontId){return '"'+memoryBookFontFamily(fontId)+'","Noto Sans Myanmar",sans-serif';}
async function memoryBookApplyFont(fontId,root=document.getElementById("memory-book-modal")){
 registerMemoryBookFonts();
 const family=memoryBookFontFamily(fontId);
 if(document.fonts?.load){
  const loaded=await document.fonts.load('500 22px "'+family+'"',"မိသားစုအမှတ်တရများ · Together, Always");
  if(!loaded.length)throw new Error("The selected book font could not be loaded. Choose another font and try again.");
 }
 if(root)root.style.setProperty("--jn-book-font-family",'"'+family+'"');
 return family;
}
function memoryBookPopulateFontSelect(select,fontId){
 if(!select)return;
 registerMemoryBookFonts();
 if(!select.dataset.catalogReady){
  select.replaceChildren();
  const groups=new Map();
  memoryBookFontCatalog.forEach(font=>{
   if(!groups.has(font.group)){
    const group=document.createElement("optgroup");group.label=font.group;groups.set(font.group,group);select.append(group);
   }
   const option=document.createElement("option");option.value=font.id;option.textContent=font.label;
   groups.get(font.group).append(option);
  });
  select.dataset.catalogReady="1";
 }
 select.value=memoryBookFontMap.has(fontId)?fontId:memoryBookDefaultFont;
}
function memoryBookStoryText(metadata,album){
 const candidates=[album?.story,album?.description,album?.aboutNotes,metadata?.story,metadata?.description,metadata?.aboutNotes];
 return candidates.map(value=>String(value||"").trim()).find(Boolean)||"";
}

function memoryBookConfigForAlbum(album){
 const saved=album?.bookConfig&&typeof album.bookConfig==="object"?album.bookConfig:{};
 const coverStyle=["heirloom","scrapbook","editorial","botanical"].includes(saved.coverTheme||saved.coverStyle)?(saved.coverTheme||saved.coverStyle):"heirloom";
 const coverFormat=["classic-frame","photo-led","editorial-minimal"].includes(saved.coverFormat)?saved.coverFormat:"classic-frame";
 const paperTexture=["paper-fiber","canson-charcoal","kraft-atelier","golden-parchment","snow-cotton"].includes(saved.paperTexture)?saved.paperTexture:"paper-fiber";
 const stickyTexture=["paper-fiber","canson-charcoal","kraft-atelier","golden-parchment","snow-cotton"].includes(saved.stickyTexture)?saved.stickyTexture:"paper-fiber";
 return {
  font:memoryBookFontMap.has(saved.font)?saved.font:memoryBookDefaultFont,
  coverStyle,coverTheme:coverStyle,coverFormat,
  paperTexture,
  photoOrder:Array.isArray(saved.photoOrder)?saved.photoOrder.slice():[],
  pageLayouts:Array.isArray(saved.pageLayouts)?saved.pageLayouts.slice():[]
 };
}
function memoryBookPhotoCount(layout){
 return layout==="two-horizontal"||layout==="two-vertical"?2:
  layout==="three-feature-left"||layout==="three-feature-top"?3:1;
}
function memoryBookDefaultLayout(style,index){
 const layouts={
  classic:["single","two-vertical","three-feature-left"],
  scrapbook:["three-feature-top","two-horizontal","single"],
  editorial:["single","two-horizontal","three-feature-left"],
  botanical:["two-vertical","three-feature-top","single"],
  automatic:["single","two-horizontal","three-feature-left"]
 };
 const sequence=layouts[style]||layouts.automatic;
 return sequence[index%sequence.length];
}
function memoryBookBuildPageGroups(items,style,layouts){
 const groups=[];let cursor=0,pageIndex=0;
 while(cursor<items.length){
  let layout=["single","two-horizontal","two-vertical","three-feature-left","three-feature-top"].includes(layouts?.[pageIndex])
   ?layouts[pageIndex]:memoryBookDefaultLayout(style,pageIndex);
  const desired=memoryBookPhotoCount(layout),count=Math.min(desired,items.length-cursor);
  if(count===1)layout="single";
  else if(count===2&&desired===3)layout="two-horizontal";
  groups.push({items:items.slice(cursor,cursor+count),startIndex:cursor,layout,style});
  cursor+=count;pageIndex++;
 }
 return groups;
}
function memoryBookAlbumPhotoItems(album){
 const gallery=document.getElementById("approvedMemoryGallery");
 const source=gallery?gallery._memoryGroups?.get(album?.id)||[]:[];
 const items=sortMemoryBookItems(source);
 const config=memoryBookConfigForAlbum(album),byId=new Map(items.map(item=>[item.id,item]));
 const ordered=config.photoOrder.map(id=>byId.get(id)).filter(Boolean);
 const used=new Set(ordered.map(item=>item.id));
 items.forEach(item=>{if(!used.has(item.id))ordered.push(item);});
 return ordered;
}
function renderMemoryBookArrangementEditor(overlay){
 const host=overlay?.querySelector("#memoryBookArrangementPages");if(!host)return;
 const items=overlay._memoryBookEditorItems||[];
 const style=overlay.querySelector('input[name="memoryBookStyle"]:checked')?.value||"automatic";
 const layouts=overlay._memoryBookPageLayouts||[];
 host.replaceChildren();
 if(!items.length){
  const empty=document.createElement("p");empty.className="memory-book-arrangement-empty";
  empty.textContent="Add photos to this album to arrange its book pages. Captions and dates will appear here as you select layouts.";
  host.append(empty);overlay._memoryBookPageLayouts=[];return;
 }
 const groups=memoryBookBuildPageGroups(items,style,layouts);
 overlay._memoryBookPageLayouts=groups.map(group=>group.layout);
 groups.forEach((group,pageIndex)=>{
  const section=document.createElement("section");section.className="memory-book-arrangement-page";
  const header=document.createElement("div");header.className="memory-book-arrangement-header";
  const heading=document.createElement("strong");heading.textContent="Page "+(pageIndex+1)+" · "+group.items.length+" photo"+(group.items.length===1?"":"s");
  const layoutLabel=document.createElement("label");layoutLabel.textContent="Layout";
  const select=document.createElement("select");select.dataset.bookLayoutIndex=String(pageIndex);
  [["single","One photo · Feature"],["two-horizontal","Two photos · Side by side"],["two-vertical","Two photos · Stacked"],["three-feature-left","Three photos · Feature left"],["three-feature-top","Three photos · Feature above"]].forEach(([value,label])=>{
   const option=document.createElement("option");option.value=value;option.textContent=label;select.append(option);
  });
  select.value=group.layout;layoutLabel.append(select);header.append(heading,layoutLabel);section.append(header);
  group.items.forEach((item,index)=>{
   const globalIndex=group.startIndex+index;
   const row=document.createElement("article");row.className="memory-book-arrangement-photo";
   const img=document.createElement("img");img.src=item.thumbnailUrl||item.legacyThumbnailUrl||item.viewerUrl||"";img.alt=item.caption||"Album photo";img.loading="lazy";
   const copy=document.createElement("div");copy.className="memory-book-arrangement-copy";
   const caption=document.createElement("strong");caption.textContent=String(item.caption||"").trim()||"Untitled memory";
   const date=document.createElement("small");date.textContent=memoryPhotoDateDisplay(item)||"Date not set";
   copy.append(caption,date);
   const actions=document.createElement("div");actions.className="memory-book-arrangement-actions";
   const up=document.createElement("button");up.type="button";up.textContent="↑";up.title="Move photo earlier";up.disabled=globalIndex===0;up.dataset.bookMoveIndex=String(globalIndex);up.dataset.bookMoveDelta="-1";
   const down=document.createElement("button");down.type="button";down.textContent="↓";down.title="Move photo later";down.disabled=globalIndex===items.length-1;down.dataset.bookMoveIndex=String(globalIndex);down.dataset.bookMoveDelta="1";
   actions.append(up,down);row.append(img,copy,actions);section.append(row);
  });
  host.append(section);
 });
}
function memoryAlbumStyle(value){
 return ["automatic","classic","scrapbook","editorial","botanical"].includes(value)?value:"automatic";
}
function buildAlbumCollage(container,items,seed,limit){
 container.replaceChildren();
 const available=(items||[]).filter(item=>item.thumbnailUrl||item.legacyThumbnailUrl);
 const score=item=>{
  const source=String(seed)+"|"+String(item.id||item.fileName||"");
  let hash=7;
  for(let i=0;i<source.length;i++)hash=(hash*31+source.charCodeAt(i))>>>0;
  return hash;
 };
 const chosen=available.slice().sort((a,b)=>score(a)-score(b)).slice(0,limit||4);
 if(!chosen.length){
  const empty=document.createElement("div");empty.className="memory-album-collage-empty";
  empty.innerHTML='<span aria-hidden="true">✦</span><small>MEMORIES TO COME</small>';
  container.append(empty);return;
 }
 chosen.forEach((item,index)=>{
  const tile=document.createElement("div");
  tile.className="memory-album-collage-tile collage-tile-"+(index+1);
  const image=document.createElement("img");
  image.src=item.thumbnailUrl||item.legacyThumbnailUrl;
  image.alt=item.fileName||"Album memory";
  image.loading="lazy";image.decoding="async";
  image.onerror=()=>{
   if(item.thumbnailUrl&&item.legacyThumbnailUrl&&!image.dataset.legacyFallback){
    image.dataset.legacyFallback="1";image.src=item.legacyThumbnailUrl;return;
   }
   tile.classList.add("is-missing");
  };
  tile.append(image);
  if(isMemoryVideo(item)){
   const badge=document.createElement("span");badge.className="memory-album-collage-video";badge.textContent="▶";tile.append(badge);
  }
  container.append(tile);
 });
}
function showAlbumEditor(album,options={}){
 let overlay=document.getElementById("memoryAlbumEditor");
 if(!overlay){
  overlay=document.createElement("div");overlay.id="memoryAlbumEditor";overlay.className="memory-album-editor-overlay";overlay.hidden=true;
  overlay.innerHTML=`<form class="memory-album-editor memory-album-editor-book" role="dialog" aria-modal="true" aria-labelledby="memoryAlbumEditorTitle">
    <button type="button" class="memory-album-editor-close" aria-label="Close">×</button>
    <small id="memoryAlbumEditorEyebrow">BUILD YOUR MEMORY BOOK</small><h3 id="memoryAlbumEditorTitle">New album</h3>
    <label for="memoryAlbumEditorName">Album name</label><input id="memoryAlbumEditorName" maxlength="80" placeholder="e.g. Our December Together" required>
    <div class="memory-album-editor-grid"><div><label for="memoryAlbumEditorDate">Moment date</label><input id="memoryAlbumEditorDate" type="date"></div><div><label for="memoryAlbumEditorLocation">Location</label><input id="memoryAlbumEditorLocation" maxlength="250" placeholder="Yangon, Myanmar"></div></div>
    <label for="memoryAlbumEditorNotes">About the moment</label><textarea id="memoryAlbumEditorNotes" rows="4" maxlength="5000" placeholder="Write the story behind this album..."></textarea>
    <div class="memory-book-style-picker" role="radiogroup" aria-label="Choose album book style">
      <label class="memory-book-style-option"><input type="radio" name="memoryBookStyle" value="automatic" checked><span class="memory-book-style-swatch style-automatic"></span><strong>Automatic Balanced</strong><small>Varied feature, duo and collage pages</small></label>
      <label class="memory-book-style-option"><input type="radio" name="memoryBookStyle" value="classic"><span class="memory-book-style-swatch style-classic"></span><strong>Heirloom Corner Holders</strong><small>Embossed prints · Linen keepsake</small></label>
      <label class="memory-book-style-option"><input type="radio" name="memoryBookStyle" value="scrapbook"><span class="memory-book-style-swatch style-scrapbook"></span><strong>Polaroid Scrapbook</strong><small>Warm · Handmade · Playful</small></label>
      <label class="memory-book-style-option"><input type="radio" name="memoryBookStyle" value="editorial"><span class="memory-book-style-swatch style-editorial"></span><strong>Quiet Luxury Editorial</strong><small>Modern · Minimal · Clean</small></label>
      <label class="memory-book-style-option"><input type="radio" name="memoryBookStyle" value="botanical"><span class="memory-book-style-swatch style-botanical"></span><strong>Botanical Keepsake</strong><small>Soft foliage · Natural paper</small></label>
    </div>
    <section class="memory-book-paper-picker" role="radiogroup" aria-label="Choose interior paper texture">
      <div class="memory-book-cover-picker-heading"><strong>Interior paper texture</strong><small>The selected texture image supplies its own paper colour, grain and speckles. No separate paper colour is applied.</small></div>
      <div class="memory-book-paper-options">
        <label class="memory-book-paper-option"><input type="radio" name="memoryBookPaperTexture" value="paper-fiber" checked><span class="memory-book-paper-swatch paper-fiber-swatch"></span><strong>Natural Fiber</strong><small>Soft neutral · Fine handmade grain</small></label>
        <label class="memory-book-paper-option"><input type="radio" name="memoryBookPaperTexture" value="canson-charcoal"><span class="memory-book-paper-swatch paper-charcoal-swatch"></span><strong>Charcoal Canvas</strong><small>Deep grey · Rich woven grain</small></label>
        <label class="memory-book-paper-option"><input type="radio" name="memoryBookPaperTexture" value="kraft-atelier"><span class="memory-book-paper-swatch paper-kraft-swatch"></span><strong>Kraft Atelier</strong><small>Warm taupe · Natural fibre</small></label>
        <label class="memory-book-paper-option"><input type="radio" name="memoryBookPaperTexture" value="golden-parchment"><span class="memory-book-paper-swatch paper-golden-swatch"></span><strong>Golden Parchment</strong><small>Soft antique gold · Tactile paper</small></label>
        <label class="memory-book-paper-option"><input type="radio" name="memoryBookPaperTexture" value="snow-cotton"><span class="memory-book-paper-swatch paper-snow-swatch"></span><strong>Snow Cotton</strong><small>Clean white · Fine cotton grain</small></label>
      </div>
    </section>
    <section class="memory-book-cover-picker" role="radiogroup" aria-label="Choose front cover format">
      <div class="memory-book-cover-picker-heading"><strong>Cover Format</strong><small>Choose how the title, cover photo and date are arranged.</small></div>
      <div class="memory-book-cover-options">
        <label class="memory-book-cover-option"><input type="radio" name="memoryBookCoverFormat" value="classic-frame" checked><span class="memory-book-cover-swatch cover-heirloom"><i></i></span><strong>Classic Framed</strong><small>Title above · Framed photo · Date below</small></label>
        <label class="memory-book-cover-option"><input type="radio" name="memoryBookCoverFormat" value="photo-led"><span class="memory-book-cover-swatch cover-scrapbook"><i></i></span><strong>Keepsake Window</strong><small>Small framed photo · Title and notes remain prominent</small></label>
        <label class="memory-book-cover-option"><input type="radio" name="memoryBookCoverFormat" value="editorial-minimal"><span class="memory-book-cover-swatch cover-editorial"><i></i></span><strong>Editorial Minimal</strong><small>Open spacing · Refined typography</small></label>
      </div>
    </section>
    <section class="memory-book-cover-picker" role="radiogroup" aria-label="Choose front cover theme">
      <div class="memory-book-cover-picker-heading"><strong>Cover Design Themes</strong><small>These are real cover designs with their own ornaments, framing and hardcover details — not just colour palettes.</small></div>
      <div class="memory-book-cover-options">
        <label class="memory-book-cover-option"><input type="radio" name="memoryBookCoverTheme" value="heirloom" checked><span class="memory-book-cover-swatch cover-heirloom"><i></i></span><strong>Heirloom Hardcover</strong><small>Embossed double frame · Gold title plate · Corner ornaments</small></label>
        <label class="memory-book-cover-option"><input type="radio" name="memoryBookCoverTheme" value="scrapbook"><span class="memory-book-cover-swatch cover-scrapbook"><i></i></span><strong>Vintage Keepsake</strong><small>Layered title plate · Tape details · Handmade accents</small></label>
        <label class="memory-book-cover-option"><input type="radio" name="memoryBookCoverTheme" value="editorial"><span class="memory-book-cover-swatch cover-editorial"><i></i></span><strong>Modern Library</strong><small>Bound spine · Vertical band · Refined title panel</small></label>
        <label class="memory-book-cover-option"><input type="radio" name="memoryBookCoverTheme" value="botanical"><span class="memory-book-cover-swatch cover-botanical"><i></i></span><strong>Botanical Garden</strong><small>Leaf branches · Fine double border · Nature ornament</small></label>
      </div>
    </section>
    <div class="memory-book-font-field"><label for="memoryAlbumEditorFont">Book typography · Myanmar & English</label><select id="memoryAlbumEditorFont"></select><small>Choose from the custom fonts already included in Joyfulnest.</small><p id="memoryAlbumEditorFontSample" lang="my" style="margin:10px 0 0;padding:12px 14px;border:1px solid var(--jn-line);border-radius:10px;background:var(--jn-paper-deep);color:var(--jn-ink);font-size:20px;line-height:1.6">မိသားစုအမှတ်တရများ · Together, Always</p></div>
    <section class="memory-book-arrangement-editor" aria-label="Arrange book photos">
      <div class="memory-book-arrangement-title"><strong>Arrange the pages</strong><small>Move photos up or down. Choose a one-, two- or three-photo layout for each page. Captions and dates are shown from this album.</small></div>
      <div id="memoryBookArrangementPages"></div>
    </section>
    <div class="memory-album-editor-bind-note" id="memoryAlbumEditorBindNote" role="note"></div>
    <div class="memory-album-editor-actions"><button type="button" class="memory-album-editor-delete">Delete album</button><span></span><button type="button" class="memory-album-editor-cancel">Cancel</button><button type="submit" class="memory-album-editor-save">Create album</button></div>
    <p class="memory-album-editor-status" aria-live="polite"></p>
  </form>`;

  document.body.append(overlay);
  const close=(closeOptions={})=>{
   if(overlay.querySelector(".memory-album-editor-save").disabled&&overlay.dataset.uploading==="1")return;
   const fromHome=Boolean(closeOptions.cancelled&&overlay.dataset.origin==="home");
   const finishClose=()=>{
    overlay.hidden=true;
    overlay.style.removeProperty("transition");
    overlay.style.removeProperty("opacity");
    const panel=overlay.querySelector(".memory-album-editor");
    if(panel){panel.style.removeProperty("transition");panel.style.removeProperty("transform");}
    overlay.dataset.origin="";
    overlay.dataset.albumId="";
    if(closeOptions.cancelled){
     const nameInput=overlay.querySelector("#memoryAlbumEditorName");
     const dateInput=overlay.querySelector("#memoryAlbumEditorDate");
     const locInput=overlay.querySelector("#memoryAlbumEditorLocation");
     const notesInput=overlay.querySelector("#memoryAlbumEditorNotes");
     if(nameInput)nameInput.value="";
     if(dateInput)dateInput.value="";
     if(locInput)locInput.value="";
     if(notesInput)notesInput.value="";
     const st=overlay.querySelector(".memory-album-editor-status");
     if(st)st.textContent="";
    }
    const slot=overlay.querySelector(".album-editor-media");
    if(slot){const composer=document.querySelector(".memory-composer-dialog");const footer=composer.querySelector(".memory-composer-footer");while(slot.firstChild)composer.insertBefore(slot.firstChild,footer);slot.remove();}
    if(fromHome&&window.currentJoyfulnestUser&&typeof showDashboard==="function"){
     const memPage=document.getElementById("memoriesPage");if(memPage)memPage.hidden=true;
     showDashboard(window.currentJoyfulnestUser);
     if(location.hash!=="#family/home")try{history.replaceState(null,"","#family/home");}catch{}
    }
   };
   if(closeOptions.cancelled&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
    overlay.style.transition="opacity 180ms cubic-bezier(.22,1,.36,1)";
    overlay.style.opacity="0";
    const panel=overlay.querySelector(".memory-album-editor");
    if(panel){panel.style.transition="transform 180ms cubic-bezier(.22,1,.36,1)";panel.style.transform="translate3d(0,12px,0) scale(0.975)";}
    setTimeout(finishClose,180);
   }else{
    finishClose();
   }
  };
  const cancelClose=()=>close({cancelled:true});
  overlay.querySelector(".memory-album-editor-close").onclick=cancelClose;
  overlay.querySelector(".memory-album-editor-cancel").onclick=cancelClose;
  document.addEventListener("keydown",event=>{
   if(event.key==="Escape"&&!overlay.hidden){event.preventDefault();cancelClose();}
  });
  overlay.addEventListener("click",event=>{
   if(event.target===overlay){cancelClose();return;}
   const move=event.target.closest("[data-book-move-index]");
   if(!move)return;
   const index=Number(move.dataset.bookMoveIndex),delta=Number(move.dataset.bookMoveDelta);
   const items=overlay._memoryBookEditorItems||[],target=index+delta;
   if(index<0||target<0||target>=items.length)return;
   [items[index],items[target]]=[items[target],items[index]];
   overlay._memoryBookPageLayouts=(overlay._memoryBookPageLayouts||[]).slice();
   renderMemoryBookArrangementEditor(overlay);
  });
  overlay.querySelector("#memoryBookArrangementPages")?.addEventListener("change",event=>{
   const select=event.target.closest("[data-book-layout-index]");
   if(!select)return;
   const index=Number(select.dataset.bookLayoutIndex);
   overlay._memoryBookPageLayouts=(overlay._memoryBookPageLayouts||[]).slice();
   overlay._memoryBookPageLayouts[index]=select.value;
   renderMemoryBookArrangementEditor(overlay);
  });
  overlay.querySelector(".memory-book-style-picker")?.addEventListener("change",()=>{
   overlay._memoryBookPageLayouts=[];
   renderMemoryBookArrangementEditor(overlay);
  });
  overlay.querySelector("form").addEventListener("submit",async event=>{
   event.preventDefault();
   const form=event.currentTarget;
   const status=overlay.querySelector(".memory-album-editor-status");
   const save=overlay.querySelector(".memory-album-editor-save");
   const albumId=overlay.dataset.albumId||"";
   const name=overlay.querySelector("#memoryAlbumEditorName").value.trim();
   const momentDate=overlay.querySelector("#memoryAlbumEditorDate").value||null;
   const location=overlay.querySelector("#memoryAlbumEditorLocation").value.trim();
   const aboutNotes=overlay.querySelector("#memoryAlbumEditorNotes").value.trim();
   const bookStyle="automatic";
   const bookConfig={
    font:memoryBookDefaultFont,
    coverStyle:"automatic",
    coverTheme:"automatic",
    coverFormat:"automatic",
    paperTexture:"paper-fiber",
    photoOrder:(overlay._memoryBookEditorItems||[]).map(item=>item.id),
    pageLayouts:[]
   };
   const bindAfterSave=overlay.dataset.bindAfterSave==="1";
   const previewAfterSave=overlay.dataset.previewAfterSave==="1";
   if(name.length<2){status.textContent=homeText("Album name must be at least 2 characters.","အယ်လ်ဘမ်အမည် အနည်းဆုံး စာလုံး ၂ လုံး ထည့်ပါ။");return;}
   const previewWindow=previewAfterSave?window.open("about:blank","_blank"):null;
   if(previewAfterSave&&!previewWindow){
    status.textContent="Please allow pop-ups for Joyfulnest, then save your choices again.";
    return;
   }
   save.disabled=true;status.textContent=previewAfterSave?"Saving your choices and preparing the V2 preview…":bindAfterSave?"Saving your choices and preparing the album book…":"Saving album…";
   try{
    const response=await fetch(albumId?"/api/memory-albums/"+encodeURIComponent(albumId):"/api/memory-albums",{
     method:albumId?"PATCH":"POST",credentials:"same-origin",
     headers:{"Content-Type":"application/json"},
     body:JSON.stringify(bindAfterSave || previewAfterSave ? {name,momentDate,location,aboutNotes,bookStyle,bookConfig} : {name,momentDate,location,aboutNotes})
    });
    const result=await response.json().catch(()=>({}));
    if(!albumId&&response.status===409&&result.code==="ALBUM_EXISTS"&&result.existingAlbum?.id){
     if(previewWindow&&!previewWindow.closed)previewWindow.close();
     const my=document.documentElement.lang==="my";
     const message=document.createElement("span");message.textContent=my?"ဒီနာမည်နဲ့ Album ရှိပြီးသားပါ။ ":"An album with this name already exists. ";
     const open=document.createElement("button");open.type="button";open.textContent=my?"ရှိပြီးသား Album ဖွင့်ရန်":"Open existing album";
     const rename=document.createElement("button");rename.type="button";rename.textContent=my?"နာမည်ပြောင်းရန်":"Use a different name";
     status.replaceChildren(message,open,rename);
     rename.onclick=()=>{status.textContent="";};
     open.onclick=async()=>{
      open.disabled=true;rename.disabled=true;save.disabled=true;
      try{
       await Promise.all([loadApprovedMemories({fresh:true}),loadMemoryAlbums()]);
       const existingId=result.existingAlbum.id,existingName=result.existingAlbum.name;
       const hasMedia=Boolean(overlay.querySelector(".album-editor-media")&&document.getElementById("memoryFileInput").files.length);
       if(hasMedia){
        const select=document.getElementById("memoryAlbumSelect");select.value=existingName;
        if(select.value!==existingName)throw Error("Existing album could not be selected.");
        document.getElementById("newMemoryAlbumName").hidden=true;
        overlay.dataset.uploading="1";
        try{await uploadAlbumMedia(status,existingName);}finally{overlay.dataset.uploading="0";}
       }
       close();openUploadedMemoryAlbum(existingId);
      }catch(error){status.textContent=error.message||"Could not open existing album.";}
      finally{save.disabled=false;}
     };
     return;
    }
    if(!response.ok)throw new Error(result.error||"Could not save this album.");
    const hasMedia=Boolean(overlay.querySelector(".album-editor-media")&&document.getElementById("memoryFileInput").files.length);
    if(!hasMedia)close();
    await Promise.all([loadApprovedMemories(),loadMemoryAlbums()]);
    const savedAlbumId=result.album?.id||albumId;
    if(savedAlbumId){
     openUploadedMemoryAlbum(savedAlbumId);
     if(hasMedia&&!bindAfterSave&&!previewAfterSave){
      const select=document.getElementById("memoryAlbumSelect");select.value=name;
      if(select.value!==name)throw new Error("Saved album could not be selected for upload.");
      document.getElementById("newMemoryAlbumName").hidden=true;
      overlay.dataset.albumId=savedAlbumId;
      overlay.dataset.uploading="1";
      try{await uploadAlbumMedia(status,name);}finally{overlay.dataset.uploading="0";}
      close();
     }
     if(bindAfterSave)await bindMemoryAlbumBook(savedAlbumId);
     if(previewAfterSave&&!bindAfterSave){
      if(typeof window.previewMemoryBookV2!=="function")throw new Error("The V2 preview engine is not ready. Refresh Joyfulnest and try again.");
      await window.previewMemoryBookV2(savedAlbumId,previewWindow).catch(error=>console.error("Memory Book V2 preview failed",error));
     }
    }else if(previewWindow&&!previewWindow.closed){
     previewWindow.close();
    }
   }catch(error){
    if(previewWindow&&!previewWindow.closed)previewWindow.close();
    status.textContent=error.message||"Could not save this album.";
   }
   finally{save.disabled=false;}
  });
  overlay.querySelector(".memory-album-editor-delete").onclick=async()=>{
   const albumId=overlay.dataset.albumId;
   if(!albumId)return;
   const identity=hubIdentity();
   if(!await confirmContentDeletion(homeText("Delete this album and its media?","ဤအယ်လ်ဘမ်နှင့် ဓာတ်ပုံများကို ဖျက်မည်လား။"))||identity!==hubIdentity()||overlay.dataset.albumId!==albumId)return;
   const status=overlay.querySelector(".memory-album-editor-status");
   try{
    const response=await fetch("/api/memory-albums/"+encodeURIComponent(albumId),{method:"DELETE",credentials:"same-origin"});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||"Could not delete album.");
    overlay.hidden=true;activeMemoryAlbumId=null;activeMemoryAlbumItems=[];
    await Promise.all([loadApprovedMemories(),loadMemoryAlbums()]);
    document.getElementById("memoryAlbumDetailInline").hidden=true;
    document.getElementById("memory-book-modal").hidden=true;
    document.getElementById("memoryAlbumsOverview").hidden=false;
    document.getElementById("memoryAlbumsHeading").hidden=false;
   }catch(error){status.textContent=error.message||"Could not delete album.";}
  };
 }
 overlay.querySelectorAll(".memory-book-style-picker,.memory-book-paper-picker,.memory-book-cover-picker,.memory-book-font-field,.memory-book-arrangement-editor").forEach(section=>{section.hidden=true;});
 const isEdit=Boolean(album?.id);
 const bindFlow=Boolean(options.bindFlow&&isEdit);
 const previewAfterSave=Boolean(options.previewAfterSave&&isEdit&&!bindFlow);
 overlay.classList.toggle("archive-metadata-only", !bindFlow && !previewAfterSave);
 overlay.dataset.albumId=isEdit?album.id:"";
 overlay.dataset.origin=!isEdit&&(options.origin==="home"||new URLSearchParams(location.search).get("from")==="home")?"home":"memories";
 let audience=overlay.querySelector(".jn-album-audience");if(!audience){audience=document.createElement("div");audience.className="jn-album-audience";overlay.querySelector(".memory-album-editor-actions").before(audience)}audience.replaceChildren();audience.hidden=!isEdit||!["owner","family_admin"].includes(window.currentJoyfulnestUser?.role);if(!audience.hidden){const select=document.createElement("select"),label=document.createElement("label"),save=document.createElement("button"),msg=document.createElement("small");label.textContent=homeText("Album visibility","အယ်လ်ဘမ် ကြည့်ရှုခွင့်");for(const [v,en,my] of [["family","Primary family only","အဓိကမိသားစုသာ"],["guests","Family & guests","မိသားစုနှင့် Guest များ"]]){const o=document.createElement("option");o.value=v;o.textContent=homeText(en,my);select.append(o)}label.append(select);save.type="button";save.textContent=homeText("Save visibility","ကြည့်ရှုခွင့် သိမ်းရန်");save.disabled=true;audience.append(label,save,msg);const help=document.createElement("small");help.textContent=homeText("All active guests in this family can view this album when shared.","မျှဝေလိုက်ပါက ဤမိသားစုရှိ Guest အားလုံး ကြည့်ရှုနိုင်ပါမည်။");audience.append(help);const path="/family/album-audience/"+encodeURIComponent(album.id);window.JoyfulnestAPI.request(path).then(d=>{select.value=d.audience;save.disabled=false}).catch(e=>msg.textContent=e.message);save.onclick=async()=>{if(select.value==="guests"&&!confirm(homeText("Share all approved memories in this album with all active guests?","ဤအယ်လ်ဘမ်ရှိ အမှတ်တရများကို Guest အားလုံးနှင့် မျှဝေမည်လား။")))return;save.disabled=true;try{await window.JoyfulnestAPI.request(path,{method:"PATCH",body:{audience:select.value}});msg.textContent=homeText("Visibility saved","သိမ်းပြီးပါပြီ")}catch(e){msg.textContent=e.message}finally{save.disabled=false}}}

 overlay.dataset.bindAfterSave=bindFlow?"1":"0";
 overlay.dataset.previewAfterSave=previewAfterSave?"1":"0";
 overlay.querySelector("#memoryAlbumEditorEyebrow").textContent=bindFlow?"CUSTOMIZE YOUR MEMORY BOOK":isEdit?"EDIT YOUR MEMORY BOOK":"BUILD YOUR MEMORY BOOK";
 overlay.querySelector("#memoryAlbumEditorTitle").textContent=bindFlow?(album?.preparation?.activeVersion?"Update your memory book":"Bind your memory book"):isEdit?"Edit album":"Create album";
 overlay.querySelector("#memoryAlbumEditorName").value=album?.name||"";
 overlay.querySelector("#memoryAlbumEditorDate").value=album?.momentDate||"";
 overlay.querySelector("#memoryAlbumEditorLocation").value=album?.location||"";
 overlay.querySelector("#memoryAlbumEditorNotes").value=album?.aboutNotes||"";
 overlay.querySelectorAll('input[name="memoryBookStyle"]').forEach(input=>{input.checked=input.value===memoryAlbumStyle(album?.bookStyle);});
 const editorConfig=memoryBookConfigForAlbum(album);
 overlay.querySelectorAll('input[name="memoryBookCoverTheme"]').forEach(input=>{input.checked=input.value===editorConfig.coverTheme;});
 overlay.querySelectorAll('input[name="memoryBookCoverFormat"]').forEach(input=>{input.checked=input.value===editorConfig.coverFormat;});
 overlay.querySelectorAll('input[name="memoryBookPaperTexture"]').forEach(input=>{input.checked=input.value===editorConfig.paperTexture;});
 const fontSelect=overlay.querySelector("#memoryAlbumEditorFont");
 memoryBookPopulateFontSelect(fontSelect,editorConfig.font);
 const fontSample=overlay.querySelector("#memoryAlbumEditorFontSample");
 const applyFontSample=async()=>{
  if(!fontSelect||!fontSample)return;
  try{
   const family=await memoryBookApplyFont(fontSelect.value,overlay);
   fontSample.style.fontFamily='"'+family+'",sans-serif';
   fontSample.textContent="မိသားစုအမှတ်တရများ · Together, Always";
   fontSample.dataset.fontError="";
  }catch(error){
   fontSample.textContent="Font unavailable: "+(error.message||"Choose another font.");
   fontSample.dataset.fontError="1";
  }
 };
 if(fontSelect&&!fontSelect.dataset.sampleBound){
  fontSelect.addEventListener("change",applyFontSample);
  fontSelect.dataset.sampleBound="1";
 }
 applyFontSample();
 overlay._memoryBookEditorItems=isEdit?memoryBookAlbumPhotoItems(album):[];
 overlay._memoryBookPageLayouts=editorConfig.pageLayouts.slice();
 renderMemoryBookArrangementEditor(overlay);
 overlay.querySelector(".memory-album-editor-delete").hidden=!isEdit;
 overlay.querySelector(".memory-album-editor-save").textContent=previewAfterSave?(document.documentElement.lang==="my"?"ရွေးချယ်မှုသိမ်းပြီး Preview ဖွင့်ရန်":"Save choices & Preview V2"):bindFlow?homeText("Save choices & Bind the Album","ရွေးချယ်မှုသိမ်းပြီး စာအုပ်ချုပ်ရန်"):isEdit?homeText("Save changes","ပြောင်းလဲမှု သိမ်းမည်"):homeText("Create album","ဖန်တီးမည်");
 overlay.querySelector('label[for="memoryAlbumEditorName"]').textContent=homeText("Album name","အယ်လ်ဘမ်အမည်");
 overlay.querySelector("#memoryAlbumEditorName").placeholder=homeText("e.g. Our December Together","ဥပမာ - ဒီဇင်ဘာ မိသားစုခရီး");
 overlay.querySelector('label[for="memoryAlbumEditorDate"]').textContent=homeText("Moment date","ရက်စွဲ");
 overlay.querySelector('label[for="memoryAlbumEditorLocation"]').textContent=homeText("Location","နေရာ");
 overlay.querySelector("#memoryAlbumEditorLocation").placeholder=homeText("Yangon, Myanmar","ရန်ကုန်၊ မြန်မာ");
 overlay.querySelector('label[for="memoryAlbumEditorNotes"]').textContent=homeText("About the moment","အမှတ်တရအကြောင်း");
 overlay.querySelector("#memoryAlbumEditorNotes").placeholder=homeText("Write the story behind this album...","ဒီအယ်လ်ဘမ်ရဲ့ အမှတ်တရလေးကို ရေးပါ…");
 overlay.querySelector(".memory-album-editor-cancel").textContent=homeText("Cancel","မလုပ်တော့ပါ");
 overlay.querySelector(".memory-album-editor-delete").textContent=homeText("Delete album","အယ်လ်ဘမ် ဖျက်ရန်");
 const deleteAlbumButton=overlay.querySelector(".memory-album-editor-delete");
 deleteAlbumButton.hidden=!isEdit||previewAfterSave||!canDeleteOwnedMemory(album?.creatorId);
 const blocker=albumDeletionBlocker(album);
 deleteAlbumButton.disabled=Boolean(blocker);
 deleteAlbumButton.title=blocker;
 let deleteNote=overlay.querySelector(".jn-album-delete-note");
 if(!deleteNote){deleteNote=document.createElement("small");deleteNote.className="jn-album-delete-note";deleteNote.setAttribute("role","status");deleteAlbumButton.parentElement.before(deleteNote);}
 deleteNote.textContent=blocker;deleteNote.hidden=deleteAlbumButton.hidden||!blocker;
 if(previewAfterSave){
  overlay.querySelector("#memoryAlbumEditorEyebrow").textContent=document.documentElement.lang==="my"?"MEMORY BOOK V2 ဒီဇိုင်း":"DESIGN YOUR MEMORY BOOK V2";
  overlay.querySelector("#memoryAlbumEditorTitle").textContent=document.documentElement.lang==="my"?"စာအုပ်ဒီဇိုင်းကို ရွေးချယ်ပါ":"Choose your book design";
 }
 const bindNote=overlay.querySelector("#memoryAlbumEditorBindNote");
 if(bindNote){
  const my=document.documentElement.lang==="my";
  bindNote.textContent=previewAfterSave
   ?(my?"Album ထဲက ခေါင်းစဉ်၊ ရက်စွဲနဲ့ Notes ကို အလိုအလျောက်ယူပြီး မြန်မာစာ၊ စာမျက်နှာ Layout နဲ့ Cover Design ၁၀ မျိုးထဲက တစ်မျိုးကို အလိုအလျောက်ရွေးကာ Preview ဖွင့်ပေးပါမယ်။":"The preview automatically uses this album's title, date and notes, Myanmar typography, photo layouts and one of ten original cover designs.")
   :bindFlow
    ?(my?"ဓာတ်ပုံများကို စာမျက်နှာတစ်မျက်နှာလျှင် ၁ ပုံမှ ၄ ပုံအထိ အလိုအလျောက်စီပြီး Cover Design ကိုလည်း အလိုအလျောက်ရွေးချယ်ပါမယ်။ လက်ရှိစာအုပ်ကို အသစ်အောင်မြင်မှသာ အစားထိုးပါမယ်။":"Photos are automatically arranged one to four per page and one of ten cover designs is selected. The current finished book stays available until the new version is ready.")
    :isEdit
     ?(my?"Album အမည်၊ ရက်စွဲနဲ့ Notes ကို ပြင်ဆင်ပြီး Save လုပ်နိုင်ပါတယ်။ Memory Book ကိုတော့ Album ထဲက အချက်အလက်များနဲ့ အလိုအလျောက်တည်ဆောက်ပါမယ်။":"Save album title, date and notes here. The Memory Book will use these details and compose its pages automatically.")
     :(my?"Album ဖန်တီးပြီး ဓာတ်ပုံများ ထည့်ပြီးပါက စာအုပ် Preview ကိုနှိပ်ပါ။ ခေါင်းစဉ်၊ ရက်စွဲ၊ Notes၊ မြန်မာစာနဲ့ စာမျက်နှာ Layout များကို အလိုအလျောက်ထည့်သွင်းပေးပါမယ်။":"Create the album and add photos, then preview the book. Its title, date, notes, Myanmar typography and photo layouts are filled in automatically.");
 }
 overlay.querySelector(".memory-album-editor-status").textContent="";
 if(!bindFlow&&!previewAfterSave){
  overlay.querySelector("#memoryAlbumEditorEyebrow").textContent=homeText("YOUR FAMILY ARCHIVE","သင့်မိသားစု အမှတ်တရမှတ်တမ်း");
  overlay.querySelector("#memoryAlbumEditorTitle").textContent=isEdit?homeText("Update Album","အယ်လ်ဘမ် ပြင်ရန်"):homeText("Add Album","အယ်လ်ဘမ်အသစ်");
 }
 overlay.style.removeProperty("transition");overlay.style.removeProperty("opacity");
 overlay.hidden=false;overlay.querySelector("#memoryAlbumEditorName").focus();
}
function addAlbumActions(card,album){ /* Album editing remains available in the detail view. */ }
window.JoyfulnestOpenCreateAlbum=(options={})=>showAlbumEditor(null,options);
document.getElementById("createMemoryAlbum")?.addEventListener("click",()=>showAlbumEditor(null,{origin:"memories"}));
document.getElementById("manusBrowseAlbums")?.addEventListener("click",()=>{
 document.querySelector("#memoryAlbumsOverview .mnf-section-heading")?.scrollIntoView({behavior:"smooth",block:"start"});
});
document.getElementById("manusLatestCollection")?.addEventListener("click",event=>{
 const year=event.currentTarget.dataset.year;
 const filter=[...document.querySelectorAll("#manusAlbumYearFilters button")].find(button=>button.dataset.year===year);
 filter?.click();
 document.querySelector("#memoryAlbumsOverview .mnf-section-heading")?.scrollIntoView({behavior:"smooth",block:"start"});
});

function setupMobileMemoryScrollFocus(gallery){
 if(!gallery)return;
 if(gallery._memoryRevealObserver)gallery._memoryRevealObserver.disconnect();
 const cards=[...gallery.querySelectorAll(".memory-photo-card")];
 cards.forEach((card,index)=>{
  card.classList.remove("is-scroll-active","is-scroll-inactive","memory-reveal");
  card.style.removeProperty("--memory-reveal-delay");
  if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
   card.classList.add("memory-reveal");
   card.style.setProperty("--memory-reveal-delay",Math.min(index%8,7)*45+"ms");
  }
 });
 if(!("IntersectionObserver" in window)||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
  cards.forEach(card=>card.classList.add("is-memory-visible"));
  return;
 }
 const observer=new IntersectionObserver(entries=>{
  entries.forEach(entry=>{
   if(entry.isIntersecting){
    entry.target.classList.add("is-memory-visible");
    observer.unobserve(entry.target);
   }
  });
 },{root:null,rootMargin:"0px 0px -6% 0px",threshold:.08});
 cards.forEach(card=>observer.observe(card));
 gallery._memoryRevealObserver=observer;
}
function showMemoryLoadError(message){
 const host=document.getElementById("memoriesContent");if(!host)return;
 let notice=document.getElementById("memoryLoadError");
 if(!notice){
  notice=document.createElement("div");notice.id="memoryLoadError";notice.className="memory-load-error";
  notice.setAttribute("role","alert");notice.setAttribute("aria-live","polite");
  host.prepend(notice);
 }
 notice.textContent=message;
}
function clearMemoryLoadError(){
 document.getElementById("memoryLoadError")?.remove();
}
let manusFamilyMembersLoaded=false;
async function loadManusFamilyMembers(){
 const host=document.getElementById("manusFamilyMembers");
 if(!host||manusFamilyMembersLoaded)return;
 try{
  const members=await window.JoyfulnestAPI.listFamilyMembers();
  host.replaceChildren();
  if(!members.length){
   const empty=document.createElement("p");
   empty.className="manus-family-loading";
   empty.textContent="No active family members yet.";
   host.append(empty);
  }
  members.forEach(member=>{
   const person=document.createElement("div");
   person.className="manus-family-person";
   const avatar=document.createElement("span");
   avatar.className="manus-family-avatar";
   window.JoyfulnestSpace?.media(avatar,member.profilePhoto,member.initials||"✿");
   const details=document.createElement("span");
   details.className="manus-family-person-details";
   const name=document.createElement("strong");
   name.textContent=member.displayName||member.name;
   const role=document.createElement("small");
   const roles={owner:"Family owner",family_admin:"Family admin",parent:"Parent",child:"Child",guest:"Guest"};
   role.textContent=roles[member.role]||"Member";
   details.append(name,role);
   person.append(avatar,details);
   host.append(person);
  });
  manusFamilyMembersLoaded=true;
 }catch(error){
  host.replaceChildren();
  const notice=document.createElement("p");
  notice.className="manus-family-loading";
  notice.textContent="Family member details are temporarily unavailable.";
  host.append(notice);
  console.warn("Family member list unavailable",error?.status||error?.message||"request failed");
 }
}

function familyAlbumYear(album){const year=String(album.momentDate||"").slice(0,4);return /^\d{4}$/.test(year)?year:"undated";}
let manusAlbumSelectedYear="all";
let manusAlbumSearchValue="";
function normalizeMemorySearch(value){return String(value||"").normalize("NFC").toLocaleLowerCase().trim();}
function applyManusAlbumFilters(){
 const query=normalizeMemorySearch(manusAlbumSearchValue);
 const terms=query.split(/\s+/).filter(Boolean);
 const source=document.getElementById("approvedMemoryGallery");
 const albums=source?._memoryAlbums||[];
 const byAlbum=new Map(albums.map(album=>[album.id,album]));
 const results=document.getElementById("memorySearchResults");
 const resultGrid=document.getElementById("memorySearchGrid");
 if(results&&resultGrid){
  results.hidden=!query;if(!query)resultGrid.replaceChildren();
  document.getElementById("memoryAlbumsOverview")?.classList.toggle("is-memory-searching",Boolean(query));
  if(query){
   const matches=[...(source?._memoryItemsById?.values()||[])].filter(item=>{
    const album=byAlbum.get(item.albumId);
    const year=String(item.photoDate||album?.momentDate||album?.createdAt||"").match(/^\d{4}/)?.[0]||"undated";
    if(manusAlbumSelectedYear!=="all"&&year!==manusAlbumSelectedYear)return false;
    const hay=normalizeMemorySearch([item.caption,item.fileName,item.story,item.photoDate,item.photoLocation,item.contributorName,item.createdAt,item.location,album?.name,album?.aboutNotes,album?.story,album?.location,album?.momentDate].filter(Boolean).join(" "));
    return terms.every(term=>hay.includes(term));
   });
   document.getElementById("memorySearchCount").textContent=homeText(matches.length+" memories found","အမှတ်တရ "+matches.length+" ခု တွေ့ရှိပါသည်");
   reconcileMemoryCards(resultGrid,matches,albums,{silent:true});
   document.getElementById("memorySearchEmpty").hidden=matches.length>0;
  }
 }
 let visible=0;
 document.querySelectorAll("#memoryAlbumsGallery .manus-album-card").forEach(card=>{
  const year=card.dataset.year||"";
  const search=card.dataset.search||"";
  card.hidden=(manusAlbumSelectedYear!=="all"&&year!==manusAlbumSelectedYear)||(query&&!terms.every(term=>normalizeMemorySearch(search).includes(term)));if(!card.hidden)visible++;
 });
 const summary=document.getElementById("familyChapterSummary");if(summary)summary.textContent=(manusAlbumSelectedYear==="all"?homeText("All family chapters","မိသားစုအခန်းအားလုံး"):manusAlbumSelectedYear==="undated"?homeText("Undated memories","ရက်စွဲမရှိသော အမှတ်တရများ"):manusAlbumSelectedYear+" · "+homeText("Our family chapter","မိသားစုအမှတ်တရအခန်း"))+" — "+visible+" "+homeText("albums","အယ်လ်ဘမ်");
}
function renderManusAlbumFilters(albums){
 const host=document.getElementById("manusAlbumYearFilters");
 const search=document.getElementById("manusAlbumSearch");
 if(!host||!search)return;
 if(!search.dataset.bound){
  search.value=manusAlbumSearchValue;
  search.addEventListener("input",()=>{
   manusAlbumSearchValue=search.value;
   applyManusAlbumFilters();
  });
  search.dataset.bound="true";
 }
 const years=[...new Set((albums||[]).map(familyAlbumYear))].sort((a,b)=>a==="undated"?1:b==="undated"?-1:b.localeCompare(a));
 if(manusAlbumSelectedYear!=="all"&&!years.includes(manusAlbumSelectedYear))manusAlbumSelectedYear="all";
 host.replaceChildren();
 const options=[{value:"all",label:homeText("All years","နှစ်အားလုံး")},...years.map(year=>({value:year,label:year==="undated"?homeText("Undated","ရက်စွဲမရှိ"):year}))];
 const latestYear=years.find(year=>year!=="undated");
 const latestButton=document.getElementById("manusLatestCollection");
 const latestLabel=document.getElementById("manusLatestCollectionLabel");
 if(latestButton){latestButton.hidden=!latestYear;latestButton.dataset.year=latestYear||"";}
 if(latestLabel&&latestYear)latestLabel.textContent=homeText(latestYear+" collection",latestYear+" စုစည်းမှု");
 options.forEach(option=>{
  const button=document.createElement("button");
  button.type="button";
  button.className="manus-year-filter"+(manusAlbumSelectedYear===option.value?" is-active":"");
  button.dataset.year=option.value;
  button.textContent=option.label;
  button.setAttribute("aria-pressed",manusAlbumSelectedYear===option.value?"true":"false");
  button.addEventListener("click",()=>{
   manusAlbumSelectedYear=option.value;
   renderManusAlbumFilters(albums);
   host.querySelector(".manus-year-filter.is-active")?.focus({preventScroll:true});
  });
  host.append(button);
 });
 applyManusAlbumFilters();
}

let albumCollectionLoadVersion=0;
function beginAlbumCollectionLoading(){
 const grid=document.getElementById("memoryAlbumsGallery");
 const version=++albumCollectionLoadVersion;
 if(!grid)return version;
 grid.previousElementSibling?.classList.contains("album-collection-loading")&&grid.previousElementSibling.remove();
 const loader=document.createElement("div");loader.className="album-gallery-loading album-collection-loading";loader.setAttribute("role","status");
 const spinner=document.createElement("progress");spinner.className="archive-real-progress";spinner.setAttribute("aria-label","Album loading");
 const label=document.createElement("span");label.textContent=homeText("Preparing your albums…","အယ်လ်ဘမ်များ စီစဉ်နေပါသည်…");
 loader.append(spinner,label);grid.before(loader);grid.classList.add("is-collection-loading");grid.setAttribute("aria-busy","true");
 return version;
}
async function waitForArchivePreviews(images,meter){
 if(!images.length)return;
 let settled=0;if(meter){meter.max=images.length;meter.value=0;}
 await Promise.all(images.map(async img=>{
  img.loading="eager";
  try{if(img.decode)await img.decode();else if(!img.complete)await waitForMediaEvent(img,"load","error",15000);}
  catch(error){console.debug("Memory preview unavailable",error);}
  finally{if(meter)meter.value=++settled;}
 }));
}
async function finishAlbumCollectionLoading(version){
 if(version!==albumCollectionLoadVersion)return;
 const grid=document.getElementById("memoryAlbumsGallery");if(!grid)return;
 const images=[...grid.querySelectorAll("img")].slice(0,8);
 await waitForArchivePreviews(images,grid.previousElementSibling?.querySelector("progress"));
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(version!==albumCollectionLoadVersion)return;
  if(grid.previousElementSibling?.classList.contains("album-collection-loading"))grid.previousElementSibling.remove();
  grid.classList.remove("is-collection-loading");grid.removeAttribute("aria-busy");
 }));
}
// Keep existing media DOM nodes (and decoded images) across live snapshots.
function clearMemoryRenderSession(){
 ++familyHomeLoad;
 homePhotoIdentity="";
 const homeArt=document.getElementById("familyHomeFeatureArt");
 homeArt?.querySelectorAll("img").forEach(img=>img.remove());
 ++albumCollectionLoadVersion;

 for(const id of [
  "approvedMemoryGallery",
  "memoryAlbumsGallery",
  "memoryVideosGallery",
  "memoryAlbumPhotoGrid",
  "onThisDayGrid",
  "memorySearchGrid"
 ]){
  const host=document.getElementById(id);
  if(!host)continue;

  host.replaceChildren();
  delete host._memoryRenderIdentity;
  delete host._memoryAlbums;
  delete host._memoryGroups;
  delete host._memoryItemsById;

  host.dataset.loadToken=String(
   (Number(host.dataset.loadToken)||0)+1
  );
  host.classList.remove("is-arranging","is-collection-loading");
  host.removeAttribute("aria-busy");
 }

 document.querySelectorAll(".album-gallery-loading")
  .forEach(node=>node.remove());

 const search=document.getElementById("manusAlbumSearch");
 if(search)search.value="";

 const results=document.getElementById("memorySearchResults");
 if(results)results.hidden=true;

 const count=document.getElementById("memorySearchCount");
 if(count)count.textContent="";

 const empty=document.getElementById("memorySearchEmpty");
 if(empty)empty.hidden=true;

 activeMemoryAlbumId=null;
 activeMemoryAlbum=null;
 activeMemoryAlbumItems=[];
}

window.addEventListener(
 "jn-session-change",clearMemoryRenderSession
);
window.addEventListener(
 "jn-session-expired",clearMemoryRenderSession
);

function reconcileMemoryCards(host,records,albums,{offset=0,silent=false}={}){
 const old=new Map([...host.children].filter(n=>n.dataset.mediaId).map(n=>[n.dataset.mediaId,n]));
 const wanted=new Set(records.map(x=>x.id));
 for(const n of [...host.children])if(!n.hasAttribute("data-jn-v2-card")&&(n.dataset.mediaId&&!wanted.has(n.dataset.mediaId)||!n.dataset.mediaId&&[...host.children].indexOf(n)>=offset))n.remove();
 records.forEach((item,i)=>{
  let card=old.get(item.id);
  const reusable=card&&hubIdentity()&&
   card._memoryIdentity===hubIdentity()&&
   JSON.stringify(card._memoryItem)===JSON.stringify(item);
  if(!reusable){
   const replacement=createMemoryMediaCard(item,albums);
   if(card?.parentNode===host)card.replaceWith(replacement);
   card=replacement;
  }
  else{
   const previous=card._memoryItem;
   card._memoryItem=item;
   if(previous?.caption!==item.caption){
    const preview=card.querySelector(".memory-media-preview");
    let caption=card.querySelector(".memory-item-caption-display");
    if(item.caption?.trim()&&preview){if(!caption){caption=document.createElement("div");caption.className="memory-item-caption-display memory-caption-overlay";preview.append(caption);}fitMemoryTitle(caption,item.caption.trim(),12,14);caption.setAttribute("aria-label",item.caption.trim());}else caption?.remove();
    if(!isMemoryVideo(item))card.setAttribute("aria-label",item.caption||"Open photo");
   }
  }
  const at=host.children[i+offset];
  if(at!==card){host.insertBefore(card,at||null);if(silent&&!old.has(item.id)&&!matchMedia("(prefers-reduced-motion:reduce)").matches)card.animate?.([{opacity:0},{opacity:1}],{duration:180});}
 });
}
async function loadApprovedMemories({fresh=false,silent=false}={}){
 const gallery=document.getElementById("approvedMemoryGallery");if(!gallery)return;
 const user=window.currentJoyfulnestUser;if(!user||user.role==="guest")return;
 const requestUserId=user.id;
 const requestFamilyId=user.familyId;
 const requestRole=user.role;
 const collectionVersion=silent?++albumCollectionLoadVersion:beginAlbumCollectionLoading();
 try{
  // Keep the main Memories feed independent from the Albums endpoint.
  // An Albums API failure must not hide successfully loaded photos/videos.
  const [mr,ar]=await Promise.allSettled([
   window.JoyfulnestAPI.listMemories({fresh}),
   window.JoyfulnestAPI.request("/memory-albums"+(fresh?"?fresh=1":""))
  ]);
  if(window.currentJoyfulnestUser?.id!==requestUserId||
 window.currentJoyfulnestUser?.familyId!==requestFamilyId||
     window.currentJoyfulnestUser?.role!==requestRole||
     collectionVersion!==albumCollectionLoadVersion)return;
  if(mr.status!=="fulfilled"){
   if(silent)return;
   const status=mr.reason?.status||"network error";
   showMemoryLoadError("Family memories could not be loaded (Memories API: "+status+"). Refresh the page. Your uploaded files have not been deleted by this display error.");
   console.error("Memories API response failed",{status});
   return;
  }
  const memories=mr.value;
  window.JoyfulnestDynamicCovers?.registerArchive(memories.filter(i=>i.mediaType==="image").map(i=>i.id));
  if(!silent)loadManusFamilyMembers();
  let albums=[];
  let albumsError="";
  if(ar.status==="fulfilled"){
   try{albums=(ar.value.albums||[]).map(album=>({...window.JoyfulnestAPI.normalizeAlbum(album,memories),...(Number.isSafeInteger(album.photoV2Count)&&album.photoV2Count>=0?{photoV2Count:album.photoV2Count}:{})}));}
   catch(error){albumsError="Albums API: invalid response";}
  }else{
   const status=ar.reason?.status||"network error";
   albumsError="Albums API: "+status;
  }
  if(albumsError&&silent)return;
  if(albumsError){
   showMemoryLoadError("Photos and videos loaded, but albums are temporarily unavailable ("+albumsError+"). Your uploaded files have not been deleted.");
   console.error("Albums API response failed",{status:ar.status==="rejected"?(ar.reason?.status||"network error"):"invalid response"});
  }else clearMemoryLoadError();
  const grouped=new Map();memories.forEach(item=>{const k=item.albumId||"__unfiled__";if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(item);});
  gallery._memoryAlbums=albums;gallery._memoryGroups=grouped;gallery._memoryItemsById=new Map(memories.map(item=>[item.id,item]));if(gallery._memoryRenderIdentity!==hubIdentity()){
   gallery.replaceChildren();
  }
  gallery._memoryRenderIdentity=hubIdentity();
  gallery.dataset.view="feed";
  reconcileMemoryCards(gallery,memories,albums,{silent});
  gallery.hidden=!gallery.children.length;
  if(!silent)renderOnThisDay(memories,albums);else{const host=document.getElementById("onThisDayGrid");if(host){for(const card of [...host.querySelectorAll("[data-media-id]")])if(!gallery._memoryItemsById.has(card.dataset.mediaId))card.remove();}}
  const count=document.getElementById("memoryAlbumCount");albumLocalized(count,memories.length+" memories","အမှတ်တရ "+memories.length+" ခု");
  const ag=document.getElementById("memoryAlbumsGallery");
  if(ag){
   const oldAlbums=new Map([...ag.children].filter(n=>n.dataset.albumId).map(n=>[n.dataset.albumId,n]));
   const reuseAlbumCards=Boolean(hubIdentity())&&
    ag._memoryRenderIdentity===hubIdentity();
   if(!reuseAlbumCards)ag.replaceChildren();
   else for(const n of [...ag.children])
    if(!albums.some(a=>a.id===n.dataset.albumId))n.remove();
   ag._memoryRenderIdentity=hubIdentity();
   albums.sort((x,y)=>String(y.momentDate||y.createdAt||"").localeCompare(String(x.momentDate||x.createdAt||""))).forEach(album=>{
    const currentItems=grouped.get(album.id)||[];
    const items=currentItems;
    const totalItems=items.length+(album.photoV2Count||0);
    const boundStyle=album.preparation?.activeManifest?.style||album.bookStyle;
    const existing=reuseAlbumCards?oldAlbums.get(album.id):null;
    const card=existing||document.createElement("article");
   card.className="manus-album-card memory-uploaded-album-card";
   card.dataset.albumId=album.id;card.tabIndex=0;card.setAttribute("role","button");
   card.dataset.year=familyAlbumYear(album);
   card.dataset.search=(album.name+" "+(album.aboutNotes||album.story||"")+" "+(album.location||"")+" "+card.dataset.year+" "+currentItems.map(item=>[item.caption,item.contributorName,item.photoDate,item.photoLocation].filter(Boolean).join(" ")).join(" ")).toLowerCase();
   card.setAttribute("aria-label","Open album "+album.name);
   const cover=existing?.querySelector(".manus-album-cover")||document.createElement("div");
   cover.className="manus-album-cover";
   const coverPhoto=items.find(item=>item.id===album.coverMediaId&&item.mediaType==="image")||sortMemoryBookItems(items.filter(item=>item.mediaType==="image"))[0];
   const coverKey=JSON.stringify([coverPhoto?.id,album.coverCrop]);
   if(cover.dataset.coverKey!==coverKey){cover.replaceChildren();cover.dataset.coverKey=coverKey;
   if(coverPhoto){
    const image=document.createElement("img");
    const base="/api/memories/"+encodeURIComponent(coverPhoto.id);
    const cropped=album.coverCrop&&coverPhoto.id===album.coverMediaId;
    const sources=cropped?[base+"/viewer",base+"/thumbnail"]:[base+"/thumbnail",base+"/viewer"];
    let next=0;
    image.onerror=()=>{if(next<sources.length){image.src=sources[next++];return;}image.remove();const placeholder=document.createElement("span");placeholder.className="manus-album-cover-empty";placeholder.setAttribute("aria-hidden","true");cover.prepend(placeholder);};
    image.onload=()=>{image.classList.add("is-cover-ready");};
    image.src=sources[next++];
    image.alt=coverPhoto.caption||album.name;
    image.loading="lazy";
    window.JoyfulnestCrop.image(image,coverPhoto.id===album.coverMediaId?album.coverCrop:null);
    cover.append(image);
   }else{
    const emptyCover=document.createElement("span");
    emptyCover.className="manus-album-cover-empty";
    emptyCover.setAttribute("aria-hidden","true");
    cover.append(emptyCover);
   }
   }
   const coverCount=cover.querySelector(".manus-album-cover-count")||document.createElement("span");
   coverCount.className="manus-album-cover-count";
   albumLocalized(coverCount,totalItems+" "+(totalItems===1?"memory":"memories"),"အမှတ်တရ "+totalItems+" ခု");
   cover.append(coverCount);
   const info=document.createElement("div");
   info.className="manus-album-info";
   const meta=document.createElement("div");
   meta.className="manus-album-meta";
   const date=document.createElement("span");
   date.textContent=[formatAlbumDate(album.momentDate),album.location].filter(Boolean).join(" · ");if(!album.momentDate)albumLocalized(date,["Date not set",album.location].filter(Boolean).join(" · "),["ရက်စွဲမရှိ",album.location].filter(Boolean).join(" · "));
   const dot=document.createElement("span");
   dot.className="manus-album-dot";
   const count=document.createElement("span");
   albumLocalized(count,totalItems+" "+(totalItems===1?"photograph":"photographs"),"ဓာတ်ပုံ "+totalItems+" ပုံ");
   meta.append(date,dot,count);
   const title=document.createElement("h3");
   fitMemoryTitle(title,album.name,18,25);
   const story=document.createElement("p");
   story.className="manus-album-story-copy";
   if(album.aboutNotes||album.story)story.textContent=album.aboutNotes||album.story;else albumLocalized(story,"A collection of moments, kept together.","အမှတ်တရများကို အတူတကွ သိမ်းထားသည့်နေရာ။");
   info.append(meta,title,story);
   const open=document.createElement("span");
   open.className="manus-album-open";
   open.setAttribute("aria-hidden","true");
   open.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>';
   if(existing){existing.querySelector(".manus-album-info")?.replaceWith(info);}else card.append(cover,info,open);
   addAlbumActions(card,album);const pos=albums.indexOf(album);if(ag.children[pos]!==card)ag.insertBefore(card,ag.children[pos]||null);
   });
   renderManusAlbumFilters(albums);
   if(!albums.length){
    const empty=document.createElement("div");empty.className="memory-albums-empty";
    const star=document.createElement("span");star.setAttribute("aria-hidden","true");star.textContent="✦";
    const title=document.createElement("strong");albumLocalized(title,"Your family story starts here","သင့်မိသားစု ပုံပြင်လေး ဒီကနေ စပါပြီ");
    const copy=document.createElement("p");albumLocalized(copy,"Add an album to start your collection.","စုစည်းမှု စတင်ရန် အယ်လ်ဘမ်တစ်ခု ထည့်လိုက်ပါ။");
    const btn=document.createElement("button");btn.type="button";btn.className="memory-album-empty-create";
    albumLocalized(btn,"Create your first album","ပထမဆုံး အယ်လ်ဘမ် ဖန်တီးရန်");
    btn.addEventListener("click",()=>showAlbumEditor(null));
    empty.append(star,title,copy,btn);ag.append(empty);
   }
   const tc=document.getElementById("memoryAlbumTabCount");albumLocalized(tc,albums.length+" albums","အယ်လ်ဘမ် "+albums.length+" ခု");
   const heroCount=document.getElementById("manusAlbumHeroCount");albumLocalized(heroCount,memories.length+" memories","အမှတ်တရ "+memories.length+" ခု");
  }
  const vg=document.getElementById("memoryVideosGallery");
  if(vg){
   if(vg._memoryRenderIdentity!==hubIdentity()){
    vg.replaceChildren();
   }
   vg._memoryRenderIdentity=hubIdentity();const videos=memories.filter(isMemoryVideo);reconcileMemoryCards(vg,videos,albums,{silent});if(!videos.length){const p=document.createElement("p");p.className="memory-empty-state";p.textContent="No videos uploaded yet.";vg.append(p);}const vc=document.getElementById("memoryVideoCount");albumLocalized(vc,videos.length+" videos","ဗီဒီယို "+videos.length+" ခု");}
  if(activeMemoryAlbumId){
   const currentAlbum=albums.find(album=>album.id===activeMemoryAlbumId);
   if(currentAlbum){
    activeMemoryAlbum=currentAlbum;
    activeMemoryAlbumItems=resolveBoundMemoryAlbumItems(currentAlbum,gallery);
    updateMemoryAlbumBindPanel(currentAlbum);
    if(!document.getElementById("memoryAlbumDetailInline").hidden){
     const items=grouped.get(currentAlbum.id)||[],videos=items.filter(isMemoryVideo).length;
     document.getElementById("archivePhotos").textContent=items.length-videos;
     document.getElementById("archiveVideos").textContent=videos;
     document.getElementById("memoryAlbumStoryTitle").textContent=currentAlbum.name;
     document.getElementById("memoryAlbumStoryNotes").textContent=currentAlbum.aboutNotes||currentAlbum.story||"";
     renderMemoryAlbumDetailPhotos({silent});
    }
   }else if(!albumsError&&!document.getElementById("memoriesPage").hidden&&!document.getElementById("memoryAlbumDetailInline").hidden){
    activeMemoryAlbumId=null;activeMemoryAlbum=null;activeMemoryAlbumItems=[];
    document.getElementById("memoryAlbumPhotoGrid")?.replaceChildren();
    document.getElementById("memoryAlbumDetailInline").hidden=true;
    document.getElementById("memoryAlbumsOverview").hidden=false;
    document.getElementById("memoryAlbumsHeading").hidden=false;
    window.JoyfulnestRooms.setURL("memories");
   }
  }
  if(silent)window.dispatchEvent(new Event("jn-memory-snapshot"));else{setupMobileMemoryScrollFocus(gallery);setupMobileMemoryScrollFocus(vg);}
 }catch(error){
  console.error("Could not load family memories",error);
  showMemoryLoadError("Family memories could not be loaded because the request failed. Check your connection and refresh. Your uploaded files have not been deleted by this display error.");
 }finally{if(!silent)finishAlbumCollectionLoading(collectionVersion);}
}
// The shared account socket invalidates only the visible gallery; no new polling.
let memoryLiveTimer, memoryLivePending=false, memoryLiveRunning=false;
function scheduleMemoryLive(){
 clearTimeout(memoryLiveTimer);
 if(!memoryLivePending)return;
 memoryLiveTimer=setTimeout(async()=>{
  const u=window.currentJoyfulnestUser;
  const memPage=document.getElementById("memoriesPage");
  if(!u||u.role==="guest"||document.hidden||memPage.hidden||memPage.classList.contains("jn-mem-v2-mounted")){memoryLivePending=false;return;}
  if(document.getElementById("memoryAlbumsGallery")?.classList.contains("is-collection-loading")){scheduleMemoryLive();return;}
  if(memoryLiveRunning||document.querySelector("dialog[open],.memory-lightbox.is-editing-memory")||document.body.classList.contains("memory-composer-open")||!document.getElementById("memory-book-modal").hidden)return;
  memoryLivePending=false;memoryLiveRunning=true;
  try{await loadApprovedMemories({fresh:true,silent:true});}finally{memoryLiveRunning=false;if(memoryLivePending)scheduleMemoryLive();}
 },400);
}
window.addEventListener("jn-live-room",e=>{if(e.detail==="memories"||e.detail==="all"){memoryLivePending=true;scheduleMemoryLive();}});
document.addEventListener("close",scheduleMemoryLive,true);
document.addEventListener("click",()=>{if(memoryLivePending)scheduleMemoryLive();},true);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&memoryLivePending)scheduleMemoryLive();});
let activeMemoryAlbumId=null;
let activeMemoryAlbum=null;
let activeMemoryAlbumItems=[];
let activeBookSpreadIndex=0;
let memoryAlbumBindInFlight=false;
function memoryBookBoundMetadata(album){
 const signature=album?.preparation?.activeManifest?.bookSignature;
 if(!signature)return null;
 try{
  const value=JSON.parse(signature);
  return value&&typeof value==="object"?value:null;
 }catch(error){return null;}
}
function sortMemoryBookItems(items){
 return (Array.isArray(items)?items:[]).slice().sort((a,b)=>{
  const dateA=String(a.createdAt||"");const dateB=String(b.createdAt||"");
  return dateA.localeCompare(dateB)||String(a.id||"").localeCompare(String(b.id||""));
 });
}
function resolveBoundMemoryAlbumItems(album,gallery){
 const preparation=album?.preparation||{};
 const manifest=preparation.activeManifest;
 const all=gallery?gallery._memoryItemsById||new Map():new Map();
 if(manifest&&Array.isArray(manifest.pages)){
  const items=[];
  manifest.pages.forEach(page=>{
   (page.mediaIds||[]).forEach(id=>{
    const source=all.get(id)||{};
    const snapshot=(page.mediaSnapshots||[]).find(entry=>entry.id===id)||{};
    items.push({
     ...source,id,
     caption:Object.prototype.hasOwnProperty.call(snapshot,"caption")?snapshot.caption:(source.caption||""),
     photoDate:Object.prototype.hasOwnProperty.call(snapshot,"photoDate")?snapshot.photoDate:(source.photoDate||null),
     unavailable:!all.has(id)
    });
   });
  });
  return items;
 }
 return sortMemoryBookItems(gallery?gallery._memoryGroups?.get(album?.id)||[]:[]);
}
function updateMemoryAlbumBindPanel(album,mode){
 const panel=document.getElementById("memoryAlbumBindPanel");
 const button=document.getElementById("memoryAlbumBindButton");
 const title=document.getElementById("memoryAlbumBindTitle");
 const message=document.getElementById("memoryAlbumBindMessage");
 const progress=document.getElementById("memoryAlbumBindProgress");
 if(!panel||!button||!album)return;
 const prep=album.preparation||{status:"not_bound",activeVersion:0};
 const running=prep.status==="preparing"||prep.status==="awaiting_bind";
 const needsBinding=!prep.activeManifest||prep.status==="needs_binding"||prep.status==="not_bound"||prep.status==="failed";
 const hasCurrentBook=Boolean(prep.pdfExport&&Number(prep.pdfExport.version)===Number(prep.activeVersion));
 const needsBookSave=Boolean(prep.activeManifest&&prep.status==="ready"&&!hasCurrentBook);
 const done=mode==="done";
 panel.hidden=!(needsBinding||needsBookSave||running||done||Boolean(prep.activeManifest));
 if(panel.hidden)return;
 const my=document.documentElement.lang==="my";
 const isUpdate=Number(prep.activeVersion)>0;
 button.hidden=running;
 button.disabled=running||memoryAlbumBindInFlight;
 button.textContent=my
  ?(isUpdate?"Update the Album · စာအုပ်ကို ပြန်အပ်ဒိတ်ရန်":"Bind the Album · စာအုပ်ဖန်တီးရန်")
  :(isUpdate?"Update the Album":"Bind the Album");
 if(done){
  title.textContent=my?"စာအုပ်ကို အောင်မြင်စွာ အပ်ဒိတ်လုပ်ပြီးပါပြီ":"Your book is now up to date";
  const diff=prep.diff||{};
  message.textContent=my?"ပြောင်းလဲထားသော စာမျက်နှာ "+(diff.changedPages||0)+" မျက်နှာကို ပြန်တည်ဆောက်ပြီး မပြောင်းလဲသော "+(diff.reusedPages||0)+" မျက်နှာကို ပြန်လည်အသုံးပြုထားပါသည်။":"Updated "+(diff.changedPages||0)+" changed pages and reused "+(diff.reusedPages||0)+" unchanged pages.";
 }else if(running){
  title.textContent=my?"စာအုပ်ကို တည်ဆောက်ပြီး ချိတ်ဆက်နေပါသည်":"Preparing and binding your book";
  message.textContent=my?"မူလစာအုပ်ကို မပြောင်းသေးပါ။ ပြင်ဆင်မှု အောင်မြင်ပြီးမှသာ အပ်ဒိတ်လုပ်ပါမည်။":"Your current bound book stays in place until the new version is ready.";
 }else if(prep.status==="ready"&&hasCurrentBook){
  title.textContent=my?"သင့်စာအုပ် အသင့်ဖြစ်နေပါပြီ":"Your memory book is ready";
  message.textContent=my?"Layout ပြောင်းခြင်း၊ ဓာတ်ပုံပြင်ဆင်ခြင်း သို့မဟုတ် စာအုပ်အသစ် ပြန်တည်ဆောက်လိုသည့်အခါ Update the Album ကိုနှိပ်နိုင်ပါသည်။":"You can press Update the Album whenever you want to rebuild the book or apply new layout and photo changes.";
 }else{
  title.textContent=my?(isUpdate?"အယ်လ်ဘမ်မှာ ပြင်ဆင်ချက်အသစ်များ ရှိနေပါသည်":"သင့်အယ်လ်ဘမ်ကို စာအုပ်အဖြစ် ချိတ်ဆက်ရန် အသင့်ဖြစ်ပါပြီ"):(isUpdate?"Your album has changes waiting":"Your album is ready to be bound as a book");
  const failure=String(prep.error||"").trim();
  message.textContent=failure
   ?(my?"စာအုပ်တည်ဆောက်ရာတွင် အမှားဖြစ်ခဲ့သည် — "+failure+"။ Bind ခလုတ်ကို ထပ်နှိပ်ပြီး ပြန်ကြိုးစားနိုင်ပါသည်။":"The book could not be prepared: "+failure+". Press Bind to retry.")
   :my
    ?(isUpdate?"ပြင်ဆင်ချက်များ သိမ်းဆည်းပြီးပါပြီ။ Update the Album ကိုနှိပ်မှသာ အယ်လ်ဘမ်စာအုပ်ကို အပ်ဒိတ်လုပ်ပါမည်။ မပြောင်းလဲသော စာမျက်နှာများကို ပြန်မတည်ဆောက်ပါ။":"ဓာတ်ပုံများ၊ Caption များနှင့် Design ကို စာအုပ်အဖြစ် တည်ဆောက်ရန် Bind the Album ကိုနှိပ်ပါ။")
    :(isUpdate?"Your edits are saved, but the published book remains unchanged. Press Update the Album to apply them. Only changed pages will be rebuilt.":"Press Bind the Album to prepare the selected design, photos and captions as a finished memory book.");
 }
 progress.hidden=!running;
 const cover=[...document.querySelectorAll(".memory-album-book-card[data-album-id]")].find(node=>node.dataset.albumId===album.id)?.querySelector(".memory-album-book-cover");
 if(cover){
  let statusBadge=cover.querySelector(".memory-album-preparation-badge");
  const showBadge=["not_bound","needs_binding","preparing","awaiting_bind","failed"].includes(prep.status);
  if(showBadge&&!statusBadge){statusBadge=document.createElement("span");statusBadge.className="memory-album-preparation-badge";cover.append(statusBadge);}
  if(statusBadge){
   statusBadge.classList.toggle("is-working",running);
   statusBadge.classList.toggle("is-dirty",needsBinding&&!running);
   if(!showBadge)statusBadge.remove();
   else statusBadge.textContent=my
    ?(prep.status==="failed"?"ပြင်ဆင်မှု မအောင်မြင်ပါ":prep.status==="preparing"?"စာအုပ်စာမျက်နှာများ ပြင်ဆင်နေပါသည်":prep.status==="awaiting_bind"?"စာအုပ်ချိတ်ဆက်ရန် အသင့်ဖြစ်ပါပြီ":prep.activeManifest?"စာအုပ်အပ်ဒိတ် လိုအပ်နေပါသည်":"အယ်လ်ဘမ်ကို စာအုပ်အဖြစ် ချိတ်ဆက်ရန် လိုအပ်ပါသည်")
    :(prep.status==="failed"?"BIND FAILED":prep.status==="preparing"?"PREPARING BOOK PAGES":prep.status==="awaiting_bind"?"READY TO BIND":prep.activeManifest?"BOOK UPDATE AVAILABLE":"ALBUM NOT YET BOUND");
  }
 }
 const pct=done?100:Math.max(0,Math.min(100,Number(prep.progress)||0));
 document.getElementById("memoryAlbumBindProgressBar").style.width=pct+"%";
 const progressTrack=document.querySelector(".memory-album-bind-progress-track[role='progressbar']");
 if(progressTrack)progressTrack.setAttribute("aria-valuenow",String(pct));
 document.getElementById("memoryAlbumBindProgressValue").textContent=pct+"%";
 document.getElementById("memoryAlbumBindProgressLabel").textContent=my
  ?(done?"ပြီးဆုံးပါပြီ":(Number(prep.processedCount)||0)+" / "+(Number(prep.totalCount)||0)+" ပုံ စာမျက်နှာများ ပြင်ဆင်နေပါသည်")
  :(done?"Completed":(Number(prep.processedCount)||0)+" / "+(Number(prep.totalCount)||0)+" memories prepared");
 const diff=prep.diff||prep;
 document.getElementById("memoryAlbumBindDiff").textContent=my
  ?"ပြန်တည်ဆောက်မည့် စာမျက်နှာ "+(diff.changedPages||0)+" · ပြန်သုံးမည့် စာမျက်နှာ "+(diff.reusedPages||0)
  :"Rebuilding "+(diff.changedPages||0)+" changed pages · Reusing "+(diff.reusedPages||0)+" unchanged pages";
 }


let memoryBookPageFlip=null;
let memoryBookFlipEnginePromise=null;
let memoryBookPageFlipAlbumId=null;
let memoryBookPageFlipMode=null;
let memoryBookReaderPageDescriptors=[];
let memoryBookAudioContext=null;
let memoryBookSoundMuted=false;
let memoryBookTurning=false;
let jnBookFullscreenFallback=false;

function loadMemoryBookFlipEngine(){
 if(window.St?.PageFlip)return Promise.resolve(window.St.PageFlip);
 if(memoryBookFlipEnginePromise)return memoryBookFlipEnginePromise;
 const sources=[
  "https://cdn.jsdelivr.net/npm/page-flip/dist/js/page-flip.browser.min.js",
  "https://unpkg.com/page-flip/dist/js/page-flip.browser.min.js"
 ];
 memoryBookFlipEnginePromise=(async()=>{
  let lastError=null;
  for(const source of sources){
   try{
    await new Promise((resolve,reject)=>{
     const script=document.createElement("script");
     script.src=source;script.async=true;script.crossOrigin="anonymous";
     script.onload=()=>window.St?.PageFlip?resolve():reject(new Error("StPageFlip did not expose its browser API."));
     script.onerror=()=>reject(new Error("Could not load StPageFlip from "+source));
     document.head.append(script);
    });
    return window.St.PageFlip;
   }catch(error){lastError=error;}
  }
  throw lastError||new Error("The StPageFlip library is unavailable.");
 })().catch(error=>{memoryBookFlipEnginePromise=null;throw error;});
 return memoryBookFlipEnginePromise;
}
function memoryBookLayoutHash(value){
 const source=String(value||"");
 let hash=2166136261;
 for(let i=0;i<source.length;i++){hash^=source.charCodeAt(i);hash=Math.imul(hash,16777619);}
 return hash>>>0;
}
function memoryBookImageSource(item){
 return item?.contentUrl||item?.legacyContentUrl||item?.viewerUrl||item?.thumbnailUrl||item?.legacyThumbnailUrl||"";
}

function isMemoryBookSinglePage(){
 return window.matchMedia("(max-width:700px), (pointer:coarse) and (max-width:900px)").matches;
}
function renderMemoryBookThumbnails(){
 const tray=document.getElementById("memoryBookThumbnailTray");if(!tray)return;
 tray.replaceChildren();
 memoryBookReaderPageDescriptors.forEach((descriptor,index)=>{
  const button=document.createElement("button");button.type="button";
  button.className="jn-book-thumbnail";button.dataset.pageIndex=String(index);
  button.setAttribute("aria-label","Go to "+descriptor.label);
  if(descriptor.thumbnail){
   const image=document.createElement("img");image.src=descriptor.thumbnail;image.alt="";image.loading="lazy";button.append(image);
  }else{
   const mark=document.createElement("span");mark.className="jn-book-thumbnail-mark";
   mark.textContent=index===0?"✧":index===memoryBookReaderPageDescriptors.length-1?"◈":"▤";button.append(mark);
  }
  const label=document.createElement("small");label.textContent=descriptor.label;button.append(label);tray.append(button);
 });
 updateMemoryBookThumbnailSelection();
}
function updateMemoryBookThumbnailSelection(){
 const current=memoryBookPageFlip?.getCurrentPageIndex?.()||0;
 document.querySelectorAll("#memoryBookThumbnailTray [data-page-index]").forEach(button=>{
  const active=Number(button.dataset.pageIndex)===current;
  button.classList.toggle("is-current",active);
  if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");
 });
}
function memoryBookIsFinalSpread(pageIndex,pageCount){
 if(pageCount<=0)return false;
 const isLandscape=memoryBookPageFlip?.getOrientation?.()==="landscape";
 const finalSpreadStart=isLandscape?(pageCount%2===0?pageCount-1:pageCount-2):pageCount-1;
 return pageIndex>=Math.max(0,finalSpreadStart);
}
function updateMemoryBookClosedBackCover(pageIndex,pageCount){
 const overlay=document.getElementById("memoryBookBackCoverClosed");
 if(!overlay)return;
 const isLandscape=memoryBookPageFlip?.getOrientation?.()==="landscape";
 overlay.hidden=!(isLandscape&&memoryBookIsFinalSpread(pageIndex,pageCount)&&!memoryBookTurning);
}
function updateMemoryBookPageFlipNavigation(){
 if(!memoryBookPageFlip)return;
 const pageIndex=memoryBookPageFlip.getCurrentPageIndex()||0;
 const pageCount=memoryBookPageFlip.getPageCount()||0;
 const atBackCover=memoryBookIsFinalSpread(pageIndex,pageCount);
 const previous=document.getElementById("memoryBookPrevious");
 const next=document.getElementById("memoryBookNext");
 const count=document.getElementById("memoryBookPageCount");
 const fill=document.getElementById("memoryBookProgressFill");
 const progress=atBackCover?100:pageCount>1?Math.round(pageIndex/(pageCount-1)*100):0;
 if(fill)fill.style.width=progress+"%";
 const track=document.querySelector("#memory-book-modal .jn-book-progress");
 if(track)track.setAttribute("aria-valuenow",String(progress));
 if(count)count.textContent=pageIndex===0?"Cover":atBackCover?"Back cover":"Page "+(pageIndex+1)+" / "+pageCount;
 if(previous)previous.disabled=pageIndex<=0||memoryBookTurning;
 if(next)next.disabled=atBackCover||memoryBookTurning;
 const slider=document.getElementById("memoryBookPageSlider");
 if(slider){slider.max=String(Math.max(1,pageCount-1));slider.value=String(pageIndex);}
 updateMemoryBookClosedBackCover(pageIndex,pageCount);
 updateMemoryBookThumbnailSelection();
}

function playMemoryBookFlipSound(){
 if(memoryBookSoundMuted)return;
 try{
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return;
  memoryBookAudioContext=memoryBookAudioContext||new AudioContextClass();
  const context=memoryBookAudioContext;
  if(context.state==="suspended")context.resume().catch(()=>{});
  const length=Math.floor(context.sampleRate*.09);
  const buffer=context.createBuffer(1,length,context.sampleRate);
  const channel=buffer.getChannelData(0);
  for(let i=0;i<length;i++){const fade=1-i/length;channel[i]=(Math.random()*2-1)*fade*fade*.09;}
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
  source.buffer=buffer;filter.type="lowpass";filter.frequency.value=1350;gain.gain.value=.14;
  source.connect(filter);filter.connect(gain);gain.connect(context.destination);source.start();
 }catch(error){}
}
function destroyMemoryBookFlipbook(){
 if(memoryBookPageFlip){try{memoryBookPageFlip.destroy();}catch(error){}}
 memoryBookPageFlip=null;memoryBookPageFlipAlbumId=null;memoryBookPageFlipMode=null;
 const host=document.getElementById("memoryBookFlipbook");if(host)host.replaceChildren();
 const backCover=document.getElementById("memoryBookBackCoverClosed");if(backCover)backCover.hidden=true;
}

async function loadMemoryBookPdfViewerEngine(){
 if(window.pdfjsLib?.getDocument)return window.pdfjsLib;
 if(window.memoryBookPdfViewerPromise)return window.memoryBookPdfViewerPromise;
 window.memoryBookPdfViewerPromise=new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  script.src="https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";
  script.async=true;script.crossOrigin="anonymous";
  script.onload=()=>window.pdfjsLib?.getDocument?resolve(window.pdfjsLib):reject(new Error("PDF.js did not initialize."));
  script.onerror=()=>reject(new Error("Could not load PDF.js."));
  document.head.append(script);
 }).then(pdfjs=>{
  pdfjs.GlobalWorkerOptions.workerSrc="https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  return pdfjs;
 }).catch(error=>{window.memoryBookPdfViewerPromise=null;throw error;});
 return window.memoryBookPdfViewerPromise;
}
let memoryBookPdfDocument=null;
async function renderMemoryBookFlipbook(){
 const host=document.getElementById("memoryBookFlipbook");
 const stage=document.getElementById("memoryBookStage");
 const loading=document.getElementById("memoryBookEngineLoading");
 if(!host||!stage)throw new Error("The PDF reader stage is unavailable.");
 const [pdfjs]=await Promise.all([loadMemoryBookPdfViewerEngine(),loadMemoryBookFlipEngine()]);
 if(!memoryBookPdfDocument){
  const albumId=activeMemoryAlbum?.id;
  const response=await fetch("/api/memory-albums/"+encodeURIComponent(albumId)+"/book.pdf",{credentials:"same-origin"});
  if(!response.ok){
   const result=await response.json().catch(()=>({}));
   throw new Error(result.error||"The saved album PDF could not be opened.");
  }
  const data=new Uint8Array(await response.arrayBuffer());
  const task=pdfjs.getDocument({data});
  memoryBookPdfDocument=await task.promise;
 }
 if(!memoryBookPdfDocument?.numPages)throw new Error("The saved PDF contains no readable pages.");
 host.replaceChildren();
 const root=document.createElement("div");root.className="jn-book-root";root.style.width="100%";root.style.height="100%";host.append(root);
 const pageElements=[],descriptors=[];
 const renderScale=Math.min(2,Math.max(1.35,window.devicePixelRatio||1.35));
 for(let pageNumber=1;pageNumber<=memoryBookPdfDocument.numPages;pageNumber++){
  const pdfPage=await memoryBookPdfDocument.getPage(pageNumber);
  const viewport=pdfPage.getViewport({scale:renderScale});
  const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  canvas.setAttribute("aria-label","PDF page "+pageNumber);
  const context=canvas.getContext("2d",{alpha:false});
  context.fillStyle="#f7f3e9";context.fillRect(0,0,canvas.width,canvas.height);
  await pdfPage.render({canvasContext:context,viewport}).promise;
  const page=document.createElement("article");page.className="page";
  page.dataset.density=(pageNumber===1||pageNumber===memoryBookPdfDocument.numPages)?"hard":"soft";
  page.append(canvas);root.append(page);pageElements.push(page);
  let thumbnail="";
  try{
   const thumb=document.createElement("canvas");thumb.width=54;thumb.height=72;
   thumb.getContext("2d").drawImage(canvas,0,0,54,72);thumbnail=thumb.toDataURL("image/jpeg",.48);
  }catch(error){}
  descriptors.push({kind:pageNumber===1?"cover":pageNumber===memoryBookPdfDocument.numPages?"back":"pdf",label:pageNumber===1?"Cover":pageNumber===memoryBookPdfDocument.numPages?"Back cover":"Page "+pageNumber,labelMy:pageNumber===1?"စာအုပ်အဖုံး":pageNumber===memoryBookPdfDocument.numPages?"နောက်ဖုံး":"စာမျက်နှာ "+pageNumber,thumbnail});
  if(loading){const small=loading.querySelector("small");if(small)small.textContent="Rendering PDF page "+pageNumber+" of "+memoryBookPdfDocument.numPages+"…";}
 }
 memoryBookReaderPageDescriptors=descriptors;
 const closedBackCoverCanvas=document.getElementById("memoryBookBackCoverCanvas");
 const sourceBackCoverCanvas=pageElements[pageElements.length-1]?.querySelector("canvas");
 if(closedBackCoverCanvas&&sourceBackCoverCanvas){
  closedBackCoverCanvas.width=sourceBackCoverCanvas.width;
  closedBackCoverCanvas.height=sourceBackCoverCanvas.height;
  const backContext=closedBackCoverCanvas.getContext("2d",{alpha:false});
  backContext.fillStyle="#f7f3e9";
  backContext.fillRect(0,0,closedBackCoverCanvas.width,closedBackCoverCanvas.height);
  backContext.drawImage(sourceBackCoverCanvas,0,0);
 }
 const mobile=isMemoryBookSinglePage();
 const availableWidth=Math.max(260,stage.clientWidth||window.innerWidth);
 const availableHeight=Math.max(320,stage.clientHeight||window.innerHeight*.7);
 const pageHeight=Math.max(340,Math.min(690,availableHeight-20));
 const pageWidth=Math.max(235,Math.min(mobile?430:520,Math.floor(pageHeight*.75),mobile?availableWidth-24:Math.floor((availableWidth-40)/2)));
 const pageFlip=new window.St.PageFlip(root,{
  width:pageWidth,height:pageHeight,size:"stretch",
  minWidth:mobile?220:280,maxWidth:mobile?430:520,minHeight:320,maxHeight:690,
  startPage:0,drawShadow:true,maxShadowOpacity:.35,flippingTime:650,
  showCover:true,usePortrait:mobile,useMouseEvents:true,mobileScrollSupport:true,
  clickEventForward:true,swipeDistance:24,showPageCorners:true,disableFlipByClick:false,
  autoSize:false,maxAngle:45,startZIndex:10
 });
 pageFlip.loadFromHTML(pageElements);
 pageFlip.on("flip",event=>{
  memoryBookTurning=false;updateMemoryBookPageFlipNavigation();
  if(!memoryBookSoundMuted)playMemoryBookFlipSound();
 });
 pageFlip.on("changeState",event=>{
  memoryBookTurning=event.data==="flipping";
  updateMemoryBookPageFlipNavigation();
 });
 memoryBookPageFlip=pageFlip;memoryBookPageFlipAlbumId=activeMemoryAlbumId;memoryBookPageFlipMode=mobile?"portrait":"landscape";
 host.hidden=false;if(loading)loading.hidden=true;
 renderMemoryBookThumbnails();updateMemoryBookPageFlipNavigation();
 return true;
}
async function renderMemoryBookSpread(){
 if(!activeMemoryAlbum?.preparation?.activeManifest)return false;
 try{return await renderMemoryBookFlipbook();}
 catch(error){showMemoryBookEngineError(error);return false;}
}
function showMemoryBookEngineError(error){
 const host=document.getElementById("memoryBookFlipbook");
 const loading=document.getElementById("memoryBookEngineLoading");
 if(host)host.hidden=true;
 if(loading){
  loading.hidden=false;loading.classList.add("is-error");
  const title=loading.querySelector("strong"),message=loading.querySelector("small");
  if(title)title.textContent="The photo book could not be opened";
  if(message)message.textContent="PDF.js or StPageFlip could not load the saved PDF. Check the connection and reopen the book.";
 }
 console.error("Memory Book viewer error",error);
}
async function toggleMemoryBookFullscreen(){
 const book=document.getElementById("memory-book-modal");
 const button=document.getElementById("memoryBookFullscreenToggle");
 if(!book)return;
 if(jnBookFullscreenFallback){
  jnBookFullscreenFallback=false;book.classList.remove("is-fullscreen-fallback");
 }else if(document.fullscreenElement===book){
  try{await document.exitFullscreen();}catch(error){}
  return;
 }else{
  try{
   if(typeof book.requestFullscreen!=="function")throw new Error("Fullscreen is not supported");
   await book.requestFullscreen();
  }catch(error){
   jnBookFullscreenFallback=true;book.classList.add("is-fullscreen-fallback");
  }
 }
 if(button){
  const active=jnBookFullscreenFallback||document.fullscreenElement===book;
  button.textContent=active?"× Exit fullscreen":"⛶ Fullscreen";
  button.setAttribute("aria-pressed",String(active));
 }
 requestAnimationFrame(()=>{memoryBookPageFlip?.update();updateMemoryBookPageFlipNavigation();});
}
document.addEventListener("fullscreenchange",()=>{
 const book=document.getElementById("memory-book-modal");
 const button=document.getElementById("memoryBookFullscreenToggle");
 const active=Boolean(book&&document.fullscreenElement===book);
 if(button&&!jnBookFullscreenFallback){
  button.textContent=active?"× Exit fullscreen":"⛶ Fullscreen";
  button.setAttribute("aria-pressed",String(active));
 }
 requestAnimationFrame(()=>{memoryBookPageFlip?.update();updateMemoryBookPageFlipNavigation();});
});
function closeMemoryBookReader(){
 const book=document.getElementById("memory-book-modal");if(!book)return;
 if(document.fullscreenElement===book)document.exitFullscreen?.().catch(()=>{});
 jnBookFullscreenFallback=false;book.classList.remove("is-fullscreen-fallback");book.hidden=true;
 const fullscreenButton=document.getElementById("memoryBookFullscreenToggle");
 if(fullscreenButton){fullscreenButton.textContent="⛶ Fullscreen";fullscreenButton.setAttribute("aria-pressed","false");}
 document.body.classList.remove("jn-book-open");document.documentElement.classList.remove("jn-book-open");
 destroyMemoryBookFlipbook();
 if(memoryBookPdfDocument){try{memoryBookPdfDocument.destroy();}catch(error){}memoryBookPdfDocument=null;}
 document.getElementById("memoryAlbumDetailInline")?.querySelector("#memoryAlbumStoryViewAlbum")?.focus({preventScroll:true});
}
function clearMemoryBookSession(){
 closeMemoryBookReader();
 destroyMemoryBookFlipbook();
 memoryBookReaderPageDescriptors=[];
 memoryBookTurning=false;
}

window.addEventListener(
 "jn-session-change",clearMemoryBookSession
);
window.addEventListener(
 "jn-session-expired",clearMemoryBookSession
);

function bindMemoryBookControls(){
 const book=document.getElementById("memory-book-modal");
 if(!book||book.dataset.bound==="1")return;
 book.dataset.bound="1";
 document.getElementById("memoryBookPrevious")?.addEventListener("click",()=>{
  if(memoryBookPageFlip&&!memoryBookTurning)memoryBookPageFlip.flipPrev();
 });
 document.getElementById("memoryBookNext")?.addEventListener("click",()=>{
  if(memoryBookPageFlip&&!memoryBookTurning)memoryBookPageFlip.flipNext();
 });
 document.getElementById("memoryBookPageSlider")?.addEventListener("input",event=>{
  if(memoryBookPageFlip)memoryBookPageFlip.turnToPage(Number(event.currentTarget.value)||0);
 });
 document.getElementById("memoryBookThumbnailsToggle")?.addEventListener("click",event=>{
  const tray=document.getElementById("memoryBookThumbnailTray"),button=event.currentTarget;
  if(!tray)return;tray.hidden=!tray.hidden;button.setAttribute("aria-expanded",String(!tray.hidden));
  requestAnimationFrame(()=>{memoryBookPageFlip?.update();updateMemoryBookPageFlipNavigation();});
 });
 document.getElementById("memoryBookThumbnailTray")?.addEventListener("click",event=>{
  const button=event.target.closest("[data-page-index]");
  if(button&&memoryBookPageFlip)memoryBookPageFlip.turnToPage(Number(button.dataset.pageIndex)||0);
 });
 const closedBackCover=document.getElementById("memoryBookBackCoverClosed");
 if(closedBackCover&&closedBackCover.dataset.gestureBound!=="1"){
  closedBackCover.dataset.gestureBound="1";
  let startX=null,startY=null;
  closedBackCover.addEventListener("pointerdown",event=>{
   startX=event.clientX;startY=event.clientY;
   try{closedBackCover.setPointerCapture(event.pointerId);}catch(error){}
  });
  closedBackCover.addEventListener("pointerup",event=>{
   if(startX===null)return;
   const deltaX=event.clientX-startX,deltaY=event.clientY-startY;
   startX=null;startY=null;
   if(deltaX>32&&Math.abs(deltaX)>Math.abs(deltaY)&&memoryBookPageFlip&&!memoryBookTurning){
    memoryBookPageFlip.flipPrev();
   }
  });
  closedBackCover.addEventListener("pointercancel",()=>{startX=null;startY=null;});
 }
 document.getElementById("memoryBookFontSelector")?.addEventListener("change",async event=>{
  if(!activeMemoryAlbum)return;
  const select=event.currentTarget,previousFont=memoryBookConfigForAlbum(activeMemoryAlbum).font;
  const nextFont=memoryBookFontMap.has(select.value)?select.value:memoryBookDefaultFont;
  const bookConfig=memoryBookConfigForAlbum(activeMemoryAlbum);bookConfig.font=nextFont;
  select.disabled=true;
  try{
   await memoryBookApplyFont(nextFont,book);
   const response=await fetch("/api/memory-albums/"+encodeURIComponent(activeMemoryAlbum.id),{
    method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({bookConfig})
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||"Could not save the book font.");
   activeMemoryAlbum.bookConfig=bookConfig;
   activeMemoryAlbum.preparation=activeMemoryAlbum.preparation||{};
   activeMemoryAlbum.preparation.status="needs_binding";
   activeMemoryAlbum.preparation.dirtyReason="Memory Book font changed";
   updateMemoryAlbumBindPanel(activeMemoryAlbum);
  }catch(error){
   select.value=previousFont;
   await memoryBookApplyFont(previousFont,book);
   alert(error.message||"Could not save the book font.");
  }finally{select.disabled=false;}
 });
 document.getElementById("memoryBookSoundToggle")?.addEventListener("click",event=>{
  memoryBookSoundMuted=!memoryBookSoundMuted;
  const button=event.currentTarget;
  button.textContent=memoryBookSoundMuted?"♫ Sound off":"♫ Sound on";
  button.setAttribute("aria-pressed",String(!memoryBookSoundMuted));
 });
 document.getElementById("memoryBookFullscreenToggle")?.addEventListener("click",toggleMemoryBookFullscreen);
 document.getElementById("memoryBookBackToStory")?.addEventListener("click",closeMemoryBookReader);
 window.addEventListener("resize",()=>{
  if(book.hidden)return;
  const mode=isMemoryBookSinglePage()?"portrait":"landscape";
  if(mode!==memoryBookPageFlipMode){destroyMemoryBookFlipbook();renderMemoryBookSpread();}
  else{memoryBookPageFlip?.update();updateMemoryBookPageFlipNavigation();}
 },{passive:true});
 document.addEventListener("keydown",event=>{
  if(book.hidden||event.target?.closest?.("input,textarea,select,video,[contenteditable=true]"))return;
  if(event.key==="Escape"){
   if(jnBookFullscreenFallback){
    jnBookFullscreenFallback=false;book.classList.remove("is-fullscreen-fallback");
    const button=document.getElementById("memoryBookFullscreenToggle");
    if(button){button.textContent="⛶ Fullscreen";button.setAttribute("aria-pressed","false");}
    return;
   }
   if(document.fullscreenElement===book)return;
   event.preventDefault();closeMemoryBookReader();return;
  }
  if(memoryBookTurning)return;
  if(event.key==="ArrowRight"){event.preventDefault();memoryBookPageFlip?.flipNext();}
  if(event.key==="ArrowLeft"){event.preventDefault();memoryBookPageFlip?.flipPrev();}
 });
}
async function openMemoryAlbumBook(){
 if(!activeMemoryAlbum)return;
 const book=document.getElementById("memory-book-modal");if(!book)return;
 // Refresh preparation metadata before deciding whether a saved book can be read.
 // A cached album list can lag behind a completed bind/PDF export.
 let preparation=activeMemoryAlbum.preparation||{};
 try{
  const response=await fetch("/api/memory-albums/"+encodeURIComponent(activeMemoryAlbum.id)+"/preparation",{
   credentials:"same-origin",cache:"no-store"
  });
  const result=await response.json().catch(()=>({}));
  if(response.ok&&result.preparation&&typeof result.preparation==="object"){
   preparation=result.preparation;
   activeMemoryAlbum.preparation=preparation;
   const gallery=document.getElementById("approvedMemoryGallery");
   const cachedAlbum=(gallery?gallery._memoryAlbums||[]:[]).find(item=>item.id===activeMemoryAlbum.id);
   if(cachedAlbum)cachedAlbum.preparation=preparation;
  }
 }catch(error){
  console.warn("Could not refresh memory book status before opening",error);
 }
 // The last successfully saved PDF remains readable while a newer update is being prepared.
 // Do not require status=ready or pdfExport.version=activeVersion here.
 if(!preparation.pdfExport?.fileId){
  alert("This album does not have a saved Memory Book PDF yet. Finish the book first.");
  updateMemoryAlbumBindPanel(activeMemoryAlbum);return;
 }
 memoryBookTurning=false;activeBookSpreadIndex=0;
 book.hidden=false;book.classList.remove("is-fullscreen-fallback");jnBookFullscreenFallback=false;
 const fullscreenButton=document.getElementById("memoryBookFullscreenToggle");
 if(fullscreenButton){fullscreenButton.textContent="⛶ Fullscreen";fullscreenButton.setAttribute("aria-pressed","false");}
 document.body.classList.add("jn-book-open");document.documentElement.classList.add("jn-book-open");
 const metadata=memoryBookBoundMetadata(activeMemoryAlbum)||{};
 document.getElementById("memoryBookTitle").textContent=metadata.name||activeMemoryAlbum.name;
 const download=document.getElementById("memoryBookDownloadPdf");
 if(download){
  download.href="/api/memory-albums/"+encodeURIComponent(activeMemoryAlbum.id)+"/book.pdf";
  download.download=(String(activeMemoryAlbum.name||"Family Memories").replace(/[\\/:*?"<>|]+/g,"-")||"Family Memories")+" - Memory Book.pdf";
 }
 bindMemoryBookControls();
 const host=document.getElementById("memoryBookFlipbook"),loading=document.getElementById("memoryBookEngineLoading");
 if(host)host.hidden=true;
 if(loading){
  loading.hidden=false;loading.classList.remove("is-error");
  const title=loading.querySelector("strong"),message=loading.querySelector("small");
  if(title)title.textContent="Opening your family memory book";
  if(message)message.textContent="Loading the saved PDF with PDF.js…";
 }
 try{
  await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  destroyMemoryBookFlipbook();
  memoryBookPdfDocument=null;
  const rendered=await renderMemoryBookSpread();
  if(!rendered)throw new Error("PDF.js could not render the saved album PDF.");
  document.getElementById("memoryBookBackToStory")?.focus({preventScroll:true});
 }catch(error){showMemoryBookEngineError(error);}
}
async function bindMemoryAlbumBook(albumId){
 if(memoryAlbumBindInFlight)return false;
 let boundSuccessfully=false;
 const gallery=document.getElementById("approvedMemoryGallery");
 let album=(gallery?gallery._memoryAlbums||[]:[]).find(item=>item.id===albumId);
 if(!album)return false;
 if(album.preparation?.activeManifest&&album.preparation?.status==="ready"&&!(album.preparation?.pdfExport&&Number(album.preparation.pdfExport.version)===Number(album.preparation.activeVersion))){
  if(location.hash!=="#family/memories/album/"+encodeURIComponent(albumId))history.pushState(null,"","#family/memories/album/"+encodeURIComponent(albumId));
 activeMemoryAlbumId=albumId;activeMemoryAlbum=album;activeMemoryAlbumItems=resolveBoundMemoryAlbumItems(album,gallery);
  await exportMemoryAlbumPdf();
  return Boolean(album.preparation?.pdfExport&&Number(album.preparation.pdfExport.version)===Number(album.preparation.activeVersion));
 }
 memoryAlbumBindInFlight=true;
 updateMemoryAlbumBindPanel(album);
 const button=document.getElementById("memoryAlbumBindButton");
 if(button)button.disabled=true;
 const endpoint="/api/memory-albums/"+encodeURIComponent(albumId)+"/preparation";
 let preparationVersion=null;
 try{
  const startResponse=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"start"})});
  const startResult=await startResponse.json().catch(()=>({}));
  if(!startResponse.ok)throw new Error(startResult.error||"Could not start album binding.");
  preparationVersion=Number(startResult.preparation.pendingVersion);
  album.preparation=startResult.preparation;
  if(activeMemoryAlbumId===albumId&&activeMemoryAlbum)activeMemoryAlbum.preparation=startResult.preparation;
  updateMemoryAlbumBindPanel(album);
  let preparation=startResult.preparation;
  let firstChunk=true;
  while(firstChunk||preparation.status==="preparing"){
   firstChunk=false;
   const chunkResponse=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"chunk",version:preparationVersion})});
   const chunkResult=await chunkResponse.json().catch(()=>({}));
   if(!chunkResponse.ok)throw new Error(chunkResult.error||"Could not prepare album pages.");
   preparation=chunkResult.preparation;
   album.preparation=preparation;
   if(activeMemoryAlbumId===albumId&&activeMemoryAlbum)activeMemoryAlbum.preparation=preparation;
   updateMemoryAlbumBindPanel(album);
   if(preparation.status==="awaiting_bind")break;
   if(preparation.status!=="preparing")throw new Error("Album preparation stopped unexpectedly.");
  }
  const bindResponse=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"bind",version:preparationVersion})});
  const bindResult=await bindResponse.json().catch(()=>({}));
  if(!bindResponse.ok)throw new Error(bindResult.error||"The prepared book could not be bound.");
  await Promise.all([loadApprovedMemories(),loadMemoryAlbums()]);
  album=(gallery._memoryAlbums||[]).find(item=>item.id===albumId)||album;
  if(activeMemoryAlbumId===albumId){
   activeMemoryAlbum=album;
   activeMemoryAlbumItems=resolveBoundMemoryAlbumItems(album,gallery);

   document.getElementById("memoryAlbumStoryTitle").textContent=album.name;
   let boundMeta={};try{boundMeta=JSON.parse(album.preparation?.activeManifest?.bookSignature||"{}");}catch(error){}
   document.getElementById("memoryBookTitle").textContent=boundMeta.name||album.name;
   document.getElementById("memoryAlbumStoryDate").textContent=formatAlbumDate(album.momentDate);
   renderAlbumMetadata(album);
   document.getElementById("memoryAlbumStoryNotes").textContent=String(album.aboutNotes||"").trim()||"This moment is waiting for its story. Add a few words about what made this day special.";
   document.getElementById("memoryAlbumStoryNotes").classList.toggle("is-placeholder",!String(album.aboutNotes||"").trim());
   if(!document.getElementById("memory-book-modal").hidden){
    activeBookSpreadIndex=0;renderMemoryBookSpread();
    if(memoryBookPageFlip)memoryBookPageFlip.turnToPage(0);
   }
  }
  boundSuccessfully=true;
  updateMemoryAlbumBindPanel(album,"done");
  if(activeMemoryAlbumId===albumId&&activeMemoryAlbum){
   await exportMemoryAlbumPdf();
   if(!(album.preparation?.pdfExport&&Number(album.preparation.pdfExport.version)===Number(album.preparation.activeVersion))){boundSuccessfully=false;return false;}
  }
  return true;
 }catch(error){
  if(preparationVersion!==null){
   await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"failed",version:preparationVersion,error:error.message||"Album binding failed."})}).catch(()=>null);
  }
  console.error("Could not bind memory album",error);
  const latest=(gallery?gallery._memoryAlbums||[]:[]).find(item=>item.id===albumId);
  album.preparation={
   status:album.preparation?.activeManifest?"needs_binding":"not_bound",
   activeVersion:album.preparation?.activeVersion||0,
   activeManifest:album.preparation?.activeManifest||null,
   error:error.message||"Album binding failed."
  };
  if(latest)latest.preparation=album.preparation;
  if(activeMemoryAlbumId===albumId&&activeMemoryAlbum)activeMemoryAlbum.preparation=album.preparation;
  updateMemoryAlbumBindPanel(album);
  const title=document.getElementById("memoryAlbumBindTitle");
  const message=document.getElementById("memoryAlbumBindMessage");
  if(title)title.textContent=document.documentElement.lang==="my"?"စာအုပ်တည်ဆောက်မှု မအောင်မြင်ပါ":"Book binding could not be completed";
  if(message)message.textContent=error.message||"Please try binding the book again.";
  return false;
 }finally{
  memoryAlbumBindInFlight=false;
  const latest=(gallery?gallery._memoryAlbums||[]:[]).find(item=>item.id===albumId)||album;
  updateMemoryAlbumBindPanel(latest,boundSuccessfully?"done":undefined);
 }
}

let memoryBookPdfInFlight=false;
function loadMemoryBookPdfEngine(){
 if(window.PDFLib?.PDFDocument)return Promise.resolve(window.PDFLib);
 if(window.memoryBookPdfEnginePromise)return window.memoryBookPdfEnginePromise;
 window.memoryBookPdfEnginePromise=new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  script.src="https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js";
  script.async=true;
  script.onload=()=>window.PDFLib?.PDFDocument?resolve(window.PDFLib):reject(new Error("The book renderer did not initialize."));
  script.onerror=()=>reject(new Error("Could not load the book renderer."));
  document.head.append(script);
 }).catch(error=>{window.memoryBookPdfEnginePromise=null;throw error;});
 return window.memoryBookPdfEnginePromise;
}
function memoryBookCanvasImage(source){
 return new Promise((resolve,reject)=>{
  const image=new Image();image.decoding="async";image.crossOrigin="anonymous";
  image.onload=()=>resolve(image);image.onerror=()=>reject(new Error("A memory photo could not be loaded."));
  image.src=source;
  if(image.complete&&image.naturalWidth)resolve(image);
 });
}
function memoryBookImageCandidates(item){
 // Prefer the original approved media bytes; derivatives are fallbacks only.
 return [...new Set([item?.contentUrl,item?.legacyContentUrl,item?.viewerUrl,item?.thumbnailUrl,item?.legacyThumbnailUrl].filter(Boolean))];
}

function memoryBookPdfTextLines(ctx,text,maxWidth,maxLines=8){
 const value=String(text||"").trim().replace(/\r\n?/g,"\n");
 if(!value||maxWidth<=0)return [];
 const graphemes=typeof Intl!=="undefined"&&Intl.Segmenter
  ?Array.from(new Intl.Segmenter("my",{granularity:"grapheme"}).segment(value),part=>part.segment)
  :Array.from(value);
 const lines=[];let line="";
 for(const unit of graphemes){
  if(unit==="\n"){lines.push(line.trimEnd());line="";continue;}
  if(ctx.measureText(line+unit).width<=maxWidth||!line){line+=unit;continue;}
  const breakAt=line.lastIndexOf(" ");
  if(breakAt>0){
   lines.push(line.slice(0,breakAt).trimEnd());
   line=line.slice(breakAt+1).trimStart();
  }else{lines.push(line.trimEnd());line="";}
  line+=unit;
 }
 if(line.trim())lines.push(line.trimEnd());
 if(lines.length>maxLines){
  lines.length=maxLines;
  const ellipsis="…";
  const parts=typeof Intl!=="undefined"&&Intl.Segmenter
   ?Array.from(new Intl.Segmenter("my",{granularity:"grapheme"}).segment(lines[maxLines-1]||""),part=>part.segment)
   :Array.from(lines[maxLines-1]||"");
  while(parts.length&&ctx.measureText(parts.join("")+ellipsis).width>maxWidth)parts.pop();
  lines[maxLines-1]=parts.join("").trimEnd()+ellipsis;
 }
 return lines;
}
function drawMemoryBookPdfWrappedText(ctx,text,x,y,maxWidth,lineHeight,maxLines=8){
 const lines=memoryBookPdfTextLines(ctx,text,maxWidth,maxLines);
 lines.forEach((entry,index)=>ctx.fillText(entry,x,y+index*lineHeight,maxWidth));
 return lines.length;
}

function drawMemoryBookPdfCard(ctx,item,image,box,rotation=0,style="automatic",fontFamily="Noto Sans Myanmar"){
 const {x,y,w,h}=box;
 const inset=style==="editorial"?20:style==="botanical"?22:24;
 const caption=String(item?.caption||"").trim();
 const dateLabel=memoryPhotoDateDisplay(item);
 const captionFontSize=style==="editorial"?22:24;
 const captionLineHeight=27;
 ctx.save();
 ctx.textAlign="center";ctx.textBaseline="alphabetic";
 ctx.font='500 '+captionFontSize+'px "'+fontFamily+'","Noto Sans Myanmar",sans-serif';
 const captionLines=caption?memoryBookPdfTextLines(ctx,caption,Math.max(70,w-inset*2-12),3):[];
 // The paper mount reserves only the space needed by the caption and date.
 const captionArea=captionLines.length
  ?22+captionLines.length*captionLineHeight+(dateLabel?34:12)
  :(dateLabel?48:22);
 ctx.translate(x,y);ctx.rotate(rotation);
 ctx.shadowColor="rgba(25,20,12,.16)";
 ctx.shadowBlur=style==="scrapbook"?22:style==="botanical"?19:16;
 ctx.shadowOffsetX=0;ctx.shadowOffsetY=style==="classic"||style==="botanical"?8:6;
 ctx.fillStyle="#fffdf9";ctx.fillRect(-w/2,-h/2,w,h);
 ctx.shadowColor="transparent";
 ctx.strokeStyle="rgba(132,107,69,.16)";ctx.lineWidth=1;
 ctx.strokeRect(-w/2+.5,-h/2+.5,w-1,h-1);

 const frameW=Math.max(80,w-inset*2);
 const frameH=Math.max(70,h-inset*2-captionArea);
 const frameX=-frameW/2,frameY=-h/2+inset;
 ctx.fillStyle=style==="botanical"?"#f4f5eb":"#f1eee5";
 ctx.fillRect(frameX,frameY,frameW,frameH);
 ctx.strokeStyle="rgba(125,109,82,.12)";ctx.lineWidth=1;
 ctx.strokeRect(frameX+.5,frameY+.5,frameW-1,frameH-1);

 if(image&&image.naturalWidth&&image.naturalHeight){
  // Fit the complete source image inside the mount: no crop or edge clipping.
  const scale=Math.min(frameW/image.naturalWidth,frameH/image.naturalHeight);
  const drawW=image.naturalWidth*scale,drawH=image.naturalHeight*scale;
  const drawX=frameX+(frameW-drawW)/2,drawY=frameY+(frameH-drawH)/2;
  ctx.save();ctx.beginPath();ctx.rect(frameX,frameY,frameW,frameH);ctx.clip();
  ctx.drawImage(image,drawX,drawY,drawW,drawH);
  ctx.restore();

  if(isMemoryVideo(item)){
   ctx.fillStyle="rgba(37,52,43,.82)";ctx.fillRect(drawX+12,drawY+12,112,38);
   ctx.fillStyle="#fff";ctx.font='600 17px "'+fontFamily+'","Noto Sans Myanmar",sans-serif';
   ctx.textAlign="center";ctx.fillText("▶ VIDEO",drawX+68,drawY+38);
  }

  // Four holders follow the actual contain-fitted photo corners.
  const tab=Math.max(15,Math.min(25,Math.min(drawW,drawH)*.105));
  const corners=[
   [[drawX,drawY],[drawX+tab,drawY],[drawX,drawY+tab]],
   [[drawX+drawW,drawY],[drawX+drawW-tab,drawY],[drawX+drawW,drawY+tab]],
   [[drawX,drawY+drawH],[drawX,drawY+drawH-tab],[drawX+tab,drawY+drawH]],
   [[drawX+drawW,drawY+drawH],[drawX+drawW,drawY+drawH-tab],[drawX+drawW-tab,drawY+drawH]]
  ];
  corners.forEach(points=>{
   ctx.save();
   ctx.shadowColor="rgba(35,25,12,.28)";ctx.shadowBlur=4;ctx.shadowOffsetX=1;ctx.shadowOffsetY=2;
   const gradient=ctx.createLinearGradient(points[0][0],points[0][1],points[1][0],points[2][1]);
   gradient.addColorStop(0,"#dfc98f");gradient.addColorStop(.48,"#b89558");gradient.addColorStop(1,"#5c4632");
   ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);ctx.lineTo(points[1][0],points[1][1]);
   ctx.lineTo(points[2][0],points[2][1]);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
   ctx.shadowColor="transparent";ctx.strokeStyle="rgba(255,248,225,.64)";ctx.lineWidth=.8;ctx.stroke();
   ctx.restore();
  });
 }

 ctx.textAlign="center";ctx.fillStyle=style==="scrapbook"?"#624936":style==="botanical"?"#415543":"#455344";
 ctx.font='500 '+captionFontSize+'px "'+fontFamily+'","Noto Sans Myanmar",sans-serif';
 const captionTop=h/2-captionArea+22;
 captionLines.forEach((line,index)=>ctx.fillText(line,0,captionTop+index*captionLineHeight,w-inset*2-12));
 if(dateLabel){
  ctx.fillStyle="#858574";ctx.font='18px "'+fontFamily+'","Noto Sans Myanmar",sans-serif';
  ctx.fillText(dateLabel,0,h/2-16,w-inset*2-12);
 }
 ctx.restore();
}

function drawMemoryBookPdfPage(canvas,album,items,pageIndex,layout,isCover=false,isBack=false,images=[],style="automatic",isStory=false){
 const ctx=canvas.getContext("2d");
 const W=900,H=1200;
 canvas.width=W;canvas.height=H;
 const fontId=album?.bookConfig?.font||memoryBookDefaultFont;
 const fontFamily=memoryBookFontFamily(fontId);
 const fontStack='"'+fontFamily+'","Noto Sans Myanmar",sans-serif';
 const palette=style==="scrapbook"
  ?{paper:"#f6ead4",edge:"#d6b889",ink:"#624936",muted:"#9b7960",accent:"#bd805d"}
  :style==="editorial"
   ?{paper:"#f3f4ef",edge:"#c8cec8",ink:"#273d37",muted:"#77847d",accent:"#718b78"}
   :style==="botanical"
    ?{paper:"#f2f4e9",edge:"#c8d1bb",ink:"#354a3d",muted:"#7d8b76",accent:"#7c946c"}
    :{paper:"#f7f3e9",edge:"#d9cdb7",ink:"#34483b",muted:"#858574",accent:"#b9785e"};
 ctx.fillStyle=palette.paper;ctx.fillRect(0,0,W,H);
 ctx.fillStyle=palette.edge;ctx.fillRect(46,46,W-92,H-92);
 ctx.fillStyle=palette.paper;ctx.fillRect(60,60,W-120,H-120);
 ctx.strokeStyle=palette.edge;ctx.lineWidth=1;ctx.strokeRect(78,78,W-156,H-156);
 if(isStory){
  const story=memoryBookStoryText(album,activeMemoryAlbum)||"No story has been added to this album yet.";
  ctx.textAlign="center";ctx.fillStyle=palette.accent;
  ctx.font='600 22px '+fontStack;ctx.fillText("THE ALBUM STORY",W/2,180);
  ctx.fillStyle=palette.ink;ctx.font='600 48px '+fontStack;
  const titleLines=drawMemoryBookPdfWrappedText(ctx,String(album?.name||"Our family memories"),W/2,300,680,62,2);
  const dateLabel=album?.momentDate?formatAlbumDate(album.momentDate):"";
  let y=300+titleLines*62+28;
  if(dateLabel){ctx.fillStyle=palette.muted;ctx.font='24px '+fontStack;ctx.fillText(dateLabel,W/2,y,680);y+=52;}
  ctx.strokeStyle=palette.edge;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(250,y+20);ctx.lineTo(650,y+20);ctx.stroke();
  ctx.fillStyle=palette.ink;ctx.font='28px '+fontStack;
  drawMemoryBookPdfWrappedText(ctx,story,W/2,y+110,650,48,10);
  ctx.fillStyle=palette.accent;ctx.font='22px '+fontStack;ctx.fillText("JOYFULNEST",W/2,1070);
  return;
 }
 if(isCover||isBack){
  const coverStyle=["heirloom","scrapbook","editorial","botanical"].includes(album?.bookConfig?.coverStyle)?album.bookConfig.coverStyle:"heirloom";
  if(isCover){
   const coverPalette={
    heirloom:{paper:"#e9dfcc",edge:"#b89558",ink:"#51432f",accent:"#a27d42"},
    scrapbook:{paper:"#f2e4ce",edge:"#c68b68",ink:"#624936",accent:"#b97858"},
    editorial:{paper:"#f1f2ed",edge:"#87958c",ink:"#263c35",accent:"#536e61"},
    botanical:{paper:"#edf0e4",edge:"#9cab8e",ink:"#354a3d",accent:"#718a66"}
   }[coverStyle];
   ctx.fillStyle=coverPalette.paper;ctx.fillRect(0,0,W,H);
   ctx.save();
   if(coverStyle==="heirloom"){
    ctx.strokeStyle=coverPalette.edge;ctx.lineWidth=3;ctx.strokeRect(66,66,W-132,H-132);
    ctx.strokeStyle="rgba(255,255,255,.76)";ctx.lineWidth=2;ctx.strokeRect(79,79,W-158,H-158);
    ctx.fillStyle="rgba(120,91,48,.08)";ctx.fillRect(120,300,W-240,580);
    ctx.strokeStyle="rgba(184,149,88,.5)";ctx.lineWidth=1.5;ctx.strokeRect(120,300,W-240,580);
   }else if(coverStyle==="scrapbook"){
    ctx.fillStyle="rgba(255,255,255,.52)";ctx.fillRect(74,90,W-148,H-180);
    ctx.save();ctx.translate(140,160);ctx.rotate(-.13);ctx.fillStyle="#d9b98c";ctx.fillRect(-55,-16,220,34);ctx.restore();
    ctx.save();ctx.translate(730,1010);ctx.rotate(.12);ctx.fillStyle="#d9b98c";ctx.fillRect(-85,-16,210,34);ctx.restore();
    ctx.strokeStyle="rgba(170,126,83,.55)";ctx.lineWidth=2;ctx.setLineDash([7,8]);ctx.strokeRect(102,118,W-204,H-236);ctx.setLineDash([]);
   }else if(coverStyle==="editorial"){
    ctx.fillStyle="#31463b";ctx.fillRect(0,0,34,H);
    ctx.strokeStyle="#9ba99d";ctx.lineWidth=2;ctx.strokeRect(86,86,W-172,H-172);
    ctx.strokeStyle="rgba(49,70,59,.35)";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(180,280);ctx.lineTo(720,280);ctx.stroke();
   }else{
    ctx.strokeStyle="#9cab8e";ctx.lineWidth=2;ctx.strokeRect(76,76,W-152,H-152);
    ctx.strokeStyle="rgba(113,138,102,.62)";ctx.lineWidth=3;
    [[115,150,1],[785,150,-1],[115,1050,1],[785,1050,-1]].forEach(([x,y,direction])=>{
     ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+direction*45,y-50,x-direction*42,y-105,x+direction*12,y-150);ctx.stroke();
     for(let leaf=0;leaf<3;leaf++){
      const ly=y-28-leaf*34;
      ctx.beginPath();ctx.ellipse(x+direction*(leaf%2?22:-18),ly,10,21,direction*.55,0,Math.PI*2);ctx.fillStyle="#9cab8e";ctx.fill();
     }
    });
   }
   ctx.restore();
   palette.paper=coverPalette.paper;palette.edge=coverPalette.edge;palette.ink=coverPalette.ink;palette.accent=coverPalette.accent;
  }
  ctx.textAlign="center";ctx.fillStyle=palette.accent;
  ctx.font='600 24px '+fontStack;ctx.fillText("✧  JOYFULNEST  ✧",W/2,235);
  if(isBack){
   ctx.fillStyle=palette.ink;ctx.font='600 32px '+fontStack;
   drawMemoryBookPdfWrappedText(ctx,"YOUR FAMILY · YOUR MEMORIES",W/2,540,660,46,2);
   return;
  }
  ctx.fillStyle=palette.ink;ctx.font='600 52px '+fontStack;
  const titleLines=drawMemoryBookPdfWrappedText(ctx,String(album?.name||"Family Memories"),W/2,405,680,64,2);
  const dateLabel=album?.momentDate?formatAlbumDate(album.momentDate):"";
  let storyY=405+titleLines*64+34;
  if(dateLabel){
   ctx.fillStyle=palette.muted;ctx.font='25px '+fontStack;ctx.fillText(dateLabel,W/2,storyY,680);storyY+=52;
  }
  ctx.strokeStyle=palette.edge;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(310,storyY+22);ctx.lineTo(590,storyY+22);ctx.stroke();
  const story=memoryBookStoryText(album,album);
  ctx.fillStyle=palette.accent;ctx.font='600 20px '+fontStack;ctx.fillText("THE ALBUM STORY",W/2,storyY+78);
  if(story){
   ctx.fillStyle=palette.ink;ctx.font='500 23px '+fontStack;
   drawMemoryBookPdfWrappedText(ctx,story,W/2,storyY+132,650,35,5);
  }
  return;
 }
 const photoItems=Array.isArray(items)?items.slice(0,4):[];
 const photos=Array.isArray(images)?images:[];
 ctx.textAlign="left";ctx.fillStyle=palette.accent;ctx.font='600 17px '+fontStack;
 ctx.fillText("JOYFULNEST  ·  MEMORY BOOK",92,96);
 const pageDate=album?.momentDate?formatAlbumDate(album.momentDate):"";
 if(pageDate){ctx.fillStyle=palette.muted;ctx.font='16px '+fontStack;ctx.textAlign="right";ctx.fillText(pageDate,808,96);}
 const tilt=[-.018,.014,-.024,.02,.012,-.016][(pageIndex-2)%6<0?0:(pageIndex-2)%6];
 const draw=(index,box,rotation)=>drawMemoryBookPdfCard(ctx,photoItems[index],photos[index],box,rotation,style,fontFamily);
 if(photoItems.length===1){
  draw(0,{x:450,y:585,w:730,h:900},tilt);
 }else if(photoItems.length===2){
  if(layout==="two-horizontal"){
   draw(0,{x:250,y:585,w:410,h:870},-.016);
   draw(1,{x:660,y:585,w:300,h:770},.018);
  }else{
   draw(0,{x:450,y:345,w:730,h:530},-.014);
   draw(1,{x:450,y:830,w:630,h:390},.018);
  }
 }else if(photoItems.length===3){
  if(layout==="three-feature-top"){
   draw(0,{x:450,y:365,w:735,h:470},-.012);
   draw(1,{x:265,y:835,w:340,h:420},.014);
   draw(2,{x:635,y:835,w:340,h:420},-.012);
  }else{
   draw(0,{x:270,y:585,w:420,h:900},-.016);
   draw(1,{x:650,y:365,w:360,h:450},.012);
   draw(2,{x:650,y:820,w:360,h:450},-.014);
  }
 }else if(photoItems.length===4){
  const boxes=[
   {x:265,y:370,w:340,h:480},{x:635,y:370,w:340,h:480},
   {x:265,y:830,w:340,h:480},{x:635,y:830,w:340,h:480}
  ];
  boxes.forEach((box,index)=>draw(index,box,index%2?-.012:.012));
 }else{
  ctx.save();ctx.textAlign="center";ctx.fillStyle=palette.ink;
  ctx.font='500 24px '+fontStack;ctx.fillText("A MOMENT TO REMEMBER",W/2,580);ctx.restore();
 }
 ctx.textAlign="center";ctx.fillStyle=palette.muted;ctx.font='18px '+fontStack;
 ctx.fillText(String(pageIndex).padStart(2,"0"),W/2,1128);
 ctx.strokeStyle=palette.edge;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(92,1100);ctx.lineTo(808,1100);ctx.stroke();
}
async function createMemoryBookPdfPage(pdfDoc,album,items,pageIndex,layout,cover=false,back=false,style="automatic",story=false){
 const canvas=document.createElement("canvas");
 const photoItems=Array.isArray(items)?items:[];
 const images=[];
 for(const item of photoItems){
  const sources=isMemoryVideo(item)?[item.thumbnailUrl,item.legacyThumbnailUrl,item.viewerUrl].filter(Boolean):memoryBookImageCandidates(item);
  if(!sources.length)throw new Error("A photo or video thumbnail is missing from this album. Refresh the album and try again.");
  let loaded=null;
  for(const source of sources){try{loaded=await memoryBookCanvasImage(source);if(loaded?.naturalWidth)break;}catch(error){loaded=null;}}
  try{images.push(loaded||await memoryBookCanvasImage(sources[0]));}
  catch(error){throw new Error("A photo could not be loaded for your book. Check your Google Drive connection and try again.");}
  if(!images[images.length-1]?.naturalWidth)throw new Error("A photo could not be prepared for your book.");
 }
 drawMemoryBookPdfPage(canvas,album,photoItems,pageIndex,layout,cover,back,images,style,story);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.86));
 if(!blob)throw new Error("Could not prepare a book page.");
 const embeddedImage=await pdfDoc.embedJpg(await blob.arrayBuffer());
 const page=pdfDoc.addPage([432,576]);
 page.drawImage(embeddedImage,{x:0,y:0,width:432,height:576});
}
async function createMemoryBookEndpaperPdfPage(pdfDoc,style="automatic"){
 const canvas=document.createElement("canvas");canvas.width=900;canvas.height=1200;
 const ctx=canvas.getContext("2d");
 const palettes={
  scrapbook:{paper:"#f6ead4",edge:"#d6b889"},
  editorial:{paper:"#f3f4ef",edge:"#c8cec8"},
  botanical:{paper:"#f2f4e9",edge:"#c8d1bb"},
  automatic:{paper:"#f7f3e9",edge:"#d9cdb7"},
  classic:{paper:"#f7f3e9",edge:"#d9cdb7"}
 };
 const palette=palettes[style]||palettes.automatic;
 ctx.fillStyle=palette.paper;ctx.fillRect(0,0,900,1200);
 ctx.fillStyle=palette.edge;ctx.fillRect(46,46,808,1108);
 ctx.fillStyle=palette.paper;ctx.fillRect(60,60,780,1080);
 ctx.strokeStyle=palette.edge;ctx.lineWidth=1;ctx.strokeRect(78,78,744,1044);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.9));
 if(!blob)throw new Error("Could not prepare the album endpaper.");
 const image=await pdfDoc.embedJpg(await blob.arrayBuffer());
 const page=pdfDoc.addPage([432,576]);
 page.drawImage(image,{x:0,y:0,width:432,height:576});
}
async function exportMemoryAlbumPdf(){
 if(memoryBookPdfInFlight||!activeMemoryAlbum)return;
 const album=activeMemoryAlbum;
 const manifest=album.preparation?.activeManifest;
 const version=Number(album.preparation?.activeVersion||0);
 if(!manifest||!version){alert("Bind the album before finishing the book.");return;}
 if(!activeMemoryAlbumItems.length){alert("Add at least one approved photo before binding the album.");return;}
 memoryBookPdfInFlight=true;
 const button=null;
 const title=document.getElementById("memoryAlbumBindTitle");
 const message=document.getElementById("memoryAlbumBindMessage");
 if(button){button.disabled=true;button.textContent="Finishing your book…";}
 if(title)title.textContent=document.documentElement.lang==="my"?"စာအုပ်ကို အပြီးသတ်နေပါသည်":"Finishing your memory book";
 if(message)message.textContent=document.documentElement.lang==="my"?"စာမျက်နှာများကို အပြီးသတ်ပြီး သင့်မိသားစု Google Drive ထဲသို့ သိမ်းဆည်းနေပါသည်။":"Preparing the pages and saving the finished book in your family's Google Drive.";
 try{
  const PDFLib=await loadMemoryBookPdfEngine();
  let boundMetadata={};
  try{boundMetadata=JSON.parse(manifest.bookSignature||"{}");}catch(error){}
  const savedConfig=manifest.bookConfig||boundMetadata.bookConfig||album.bookConfig||{};
  const bookConfig={...memoryBookConfigForAlbum(album),...savedConfig};
  if(!memoryBookFontMap.has(bookConfig.font))bookConfig.font=memoryBookDefaultFont;
  const storyText=[
   album?.story,album?.description,album?.aboutNotes,
   activeMemoryAlbum?.story,activeMemoryAlbum?.description,activeMemoryAlbum?.aboutNotes,
   boundMetadata?.story,boundMetadata?.description,boundMetadata?.aboutNotes
  ].map(value=>String(value||"").trim()).find(Boolean)||"";
  const bookAlbum={...boundMetadata,...album,bookConfig,story:storyText,description:storyText,aboutNotes:storyText};
  const style=memoryAlbumStyle(manifest.style||bookAlbum.bookStyle);
  const fontFamily=await memoryBookApplyFont(bookConfig.font,document.getElementById("memory-book-modal"));
  if(document.fonts?.ready)await document.fonts.ready;
  try{if(document.fonts?.load)await document.fonts.load('500 24px "'+fontFamily+'"');}catch(error){}
  const pdf=await PDFLib.PDFDocument.create();
  pdf.setTitle(album.name||"Family Memories");pdf.setSubject("Joyfulnest Family Memory Book");pdf.setCreator("Joyfulnest");
  const itemById=new Map(activeMemoryAlbumItems.map(item=>[item.id,item]));
  const legacyLayouts=["single","two-horizontal","two-vertical","three-feature-left","three-feature-top","two-horizontal"];
  const bookPages=(manifest.pages||[]).map(page=>{
   const pageItems=(page.mediaIds||[]).map(id=>itemById.get(id)).filter(Boolean);
   let layout=typeof page.layout==="string"?page.layout:legacyLayouts[(Number(page.layout)||1)-1]||"single";
   if(pageItems.length===1)layout="single";
   else if(pageItems.length===2&&memoryBookPhotoCount(layout)===3)layout="two-horizontal";
   else if(pageItems.length===3&&!["three-feature-left","three-feature-top"].includes(layout))layout="three-feature-left";
   return {items:pageItems,layout};
  }).filter(page=>page.items.length);
  if(!bookPages.length){
   memoryBookBuildPageGroups(activeMemoryAlbumItems,style,bookConfig.pageLayouts).forEach(group=>{
    bookPages.push({items:group.items,layout:group.layout});
   });
  }
  const exportedIds=bookPages.flatMap(page=>page.items.map(item=>item.id));
  if(exportedIds.length!==activeMemoryAlbumItems.length||new Set(exportedIds).size!==activeMemoryAlbumItems.length){
   throw new Error("The bound book pages do not match the current album photos. Bind the album again to update the book.");
  }
  await createMemoryBookPdfPage(pdf,bookAlbum,[],0,"single",true,false,style);
  await createMemoryBookPdfPage(pdf,bookAlbum,[],1,"single",false,false,style,true);
  for(let i=0;i<bookPages.length;i++){
   const page=bookPages[i];
   await createMemoryBookPdfPage(pdf,bookAlbum,page.items,i+2,page.layout,false,false,style);
   if(message)message.textContent="Rendering photo page "+(i+1)+" of "+bookPages.length+"…";
  }
  // Keep the PDF page count even so StPageFlip treats the final back cover as a single hard page.
  if((bookPages.length+3)%2===1)await createMemoryBookEndpaperPdfPage(pdf,style);
  await createMemoryBookPdfPage(pdf,bookAlbum,[],bookPages.length+2,"single",false,true,style);
  const bytes=await pdf.save({useObjectStreams:true});
  if(bytes.byteLength>40*1024*1024)throw new Error("This book is larger than the current storage limit. Please split this album into smaller books.");
  const file=new File([bytes],(album.name||"Family Memories")+" - Memory Book.pdf",{type:"application/pdf"});
  const form=new FormData();form.append("file",file);form.append("version",String(version));
  const response=await fetch("/api/memory-albums/"+encodeURIComponent(album.id)+"/book.pdf",{method:"POST",credentials:"same-origin",body:form});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||"Google Drive could not save your finished book.");
  album.preparation.pdfExport=result.pdfExport;
  const storyDownload=document.getElementById("memoryAlbumStoryDownloadPdf");
  if(storyDownload){
   storyDownload.hidden=false;
   storyDownload.href="/api/memory-albums/"+encodeURIComponent(album.id)+"/book.pdf";
   storyDownload.download=(String(album.name||"Family Memories").replace(/[\\/:*?"<>|]+/g,"-")||"Family Memories")+" - Memory Book.pdf";
  }
  const my=document.documentElement.lang==="my";
  if(title)title.textContent=my?"စာအုပ်ကို အောင်မြင်စွာ အပြီးသတ်ပြီးပါပြီ":"Your memory book is ready";
  if(message)message.textContent=my?"စာမျက်နှာ "+bookPages.length+" မျက်နှာပါ စာအုပ်ကို Google Drive ထဲမှာ သိမ်းထားပါပြီ။":"Your "+bookPages.length+" designed pages are safely stored in this album's private Google Drive folder.";
  if(button){button.textContent=my?"Memory Book ကို ဖတ်ရန်":"Read finished book";button.disabled=false;button.onclick=()=>openMemoryAlbumBook();}
 }catch(error){
  if(title)title.textContent="Your memory book could not be finished";
  if(message)message.textContent=error.message||"Please try again.";
  updateMemoryAlbumBindPanel(album);
  console.error("Memory book PDF export failed",error);
 }finally{memoryBookPdfInFlight=false;}
}

document.getElementById("memoryAlbumBindButton")?.addEventListener("click",()=>{
 if(activeMemoryAlbumId&&activeMemoryAlbum)showAlbumEditor(activeMemoryAlbum,{bindFlow:true});
});

function renderMemoryAlbumDetailPhotos({silent=false}={}){
 const sourceGallery=document.getElementById("approvedMemoryGallery");
 const gallery=document.getElementById("memoryAlbumDetailGallery");
 const photoGrid=document.getElementById("memoryAlbumPhotoGrid");
 if(!sourceGallery||!gallery||!photoGrid||!activeMemoryAlbum)return;
 const currentItems=sortMemoryBookItems(sourceGallery._memoryGroups?.get(activeMemoryAlbum.id)||[]);
 const detailIdentity=JSON.stringify([
  hubIdentity(),activeMemoryAlbum.id
 ]);
 if(!hubIdentity()||
    photoGrid._memoryRenderIdentity!==detailIdentity){
  photoGrid.replaceChildren();
 }
 photoGrid._memoryRenderIdentity=detailIdentity;
 const add=document.getElementById("albumDetailAddMedia");if(add){add.hidden=!window.currentJoyfulnestUser||window.currentJoyfulnestUser.role==="guest";const target=activeMemoryAlbum;add.onclick=()=>openAlbumMemoryComposer(target)}
 if(add?.parentElement){
  add.parentElement.querySelector(".jn-album-header-delete")?.remove();
  const album=activeMemoryAlbum;
  if(canDeleteOwnedMemory(album.creatorId)){
   const identity=hubIdentity();
   const trash=contentTrashButton(homeText("Delete album","အယ်လ်ဘမ်ဖျက်ရန်"),async()=>{
    const reason=albumDeletionBlocker(album);
    if(reason){alert(reason);return;}
    if(!await confirmContentDeletion(homeText("Delete this album and its media?","ဤအယ်လ်ဘမ်နှင့် ဓာတ်ပုံများကို ဖျက်မည်လား။"))||identity!==hubIdentity()||activeMemoryAlbumId!==album.id)return;
    try{await window.JoyfulnestAPI.request("/memory-albums/"+encodeURIComponent(album.id),{method:"DELETE"});activeMemoryAlbumId=null;activeMemoryAlbum=null;activeMemoryAlbumItems=[];await Promise.all([loadApprovedMemories({fresh:true}),loadMemoryAlbums()]);document.getElementById("memoryAlbumDetailInline").hidden=true;document.getElementById("memoryAlbumsOverview").hidden=false;document.getElementById("memoryAlbumsHeading").hidden=false;}catch(e){alert(e.message);}
   });
   trash.classList.add("jn-album-header-delete");add.after(trash);
  }
 }
 if(silent){reconcileMemoryCards(photoGrid,currentItems,sourceGallery._memoryAlbums||[],{offset:0,silent:true});if(!currentItems.length){const empty=document.createElement("p");empty.className="memory-empty-state";empty.textContent=homeText("No photos have been added to this album yet.","ဤအယ်လ်ဘမ်တွင် ဓာတ်ပုံ မထည့်ရသေးပါ။");photoGrid.append(empty);}gallery.hidden=false;return;}
 if(!currentItems.length){
  photoGrid.replaceChildren();
  const empty=document.createElement("p");
  empty.className="memory-empty-state";
  empty.textContent=homeText("No photos have been added to this album yet.","ဤအယ်လ်ဘမ်တွင် ဓာတ်ပုံ မထည့်ရသေးပါ။");
  photoGrid.append(empty);
 }else{
  reconcileMemoryCards(
   photoGrid,currentItems,
   sourceGallery._memoryAlbums||[],
   {offset:0,silent:false}
  );
 }
 gallery.hidden=false;
 const token=String((Number(photoGrid.dataset.loadToken)||0)+1);
 photoGrid.dataset.loadToken=token;
 gallery.querySelector(".album-gallery-loading")?.remove();
 const images=[...photoGrid.querySelectorAll("img")];
 if(!images.length){photoGrid.classList.remove("is-arranging");photoGrid.removeAttribute("aria-busy");return;}
 const loader=document.createElement("div");
 loader.className="album-gallery-loading";
 loader.setAttribute("role","status");
 const spinner=document.createElement("progress");spinner.className="archive-real-progress";spinner.setAttribute("aria-label","Memory loading");
 const label=document.createElement("span");label.textContent=homeText("Preparing your memories…","အမှတ်တရပုံများ စီစဉ်နေပါသည်…");
 loader.append(spinner,label);photoGrid.before(loader);
 photoGrid.classList.add("is-arranging");photoGrid.setAttribute("aria-busy","true");
 waitForArchivePreviews(images.slice(0,8),spinner).then(()=>{
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(photoGrid.dataset.loadToken!==token)return;
   loader.remove();photoGrid.classList.remove("is-arranging");photoGrid.removeAttribute("aria-busy");
  }));
 });
}
function showMemoryAlbumStory(){
 const story=document.getElementById("memoryAlbumStory");
 const bindPanel=document.getElementById("memoryAlbumBindPanel");
 const gallery=document.getElementById("memoryAlbumDetailGallery");
 if(!story||!gallery)return;
 story.hidden=false;
 if(activeMemoryAlbum)renderMemoryAlbumDetailPhotos();
 if(bindPanel&&activeMemoryAlbum)updateMemoryAlbumBindPanel(activeMemoryAlbum);
}
function showMemoryAlbumPhotos(){
 const story=document.getElementById("memoryAlbumStory");
 const bindPanel=document.getElementById("memoryAlbumBindPanel");
 const gallery=document.getElementById("memoryAlbumDetailGallery");
 const photoGrid=document.getElementById("memoryAlbumPhotoGrid");
 if(!story||!gallery||!photoGrid||!activeMemoryAlbum)return;
 story.hidden=false;
 if(bindPanel)updateMemoryAlbumBindPanel(activeMemoryAlbum);
 renderMemoryAlbumDetailPhotos();
 requestAnimationFrame(()=>gallery.scrollIntoView({behavior:"smooth",block:"start"}));
}
function renderAlbumMetadata(album){
   const albumId=album.id;
   const place=document.getElementById("memoryAlbumStoryLocation");place.textContent=album.location||"";place.hidden=!album.location;
   const importBtn=document.getElementById("importAlbumMetadata"),importStatus=document.getElementById("importAlbumMetadataStatus");
   importBtn.hidden=!(memoryIntelligenceAccess&&["owner","family_admin"].includes(window.currentJoyfulnestUser?.role));
   importStatus.textContent="";
   importBtn.onclick=async()=>{
     importBtn.disabled=true;const userId=window.currentJoyfulnestUser?.id;let offset=0,processed=0,updated=0,failed=0;const placeStats={};
     try{do{const result=await window.JoyfulnestAPI.request("/memory-albums/"+encodeURIComponent(albumId)+"/import-metadata",{method:"POST",body:{offset}});processed+=result.processed;updated+=result.updated;failed+=result.failed;for(const [status,count] of Object.entries(result.placeStats||{}))placeStats[status]=(placeStats[status]||0)+count;offset=result.nextOffset;importStatus.textContent="Checking originals: "+processed+" photos…";}while(offset!==null&&activeMemoryAlbumId===albumId&&window.currentJoyfulnestUser?.id===userId);
       if(window.currentJoyfulnestUser?.id!==userId)return;await loadApprovedMemories();if(activeMemoryAlbumId===albumId){openUploadedMemoryAlbum(albumId);const reason={key_missing:"API key missing",key_invalid_format:"API key format invalid",key_rejected:"Geoapify rejected API key (check key and restrictions)",lookup_off:"Place names is Off in Global Admin",feature_off:"Memory Intelligence is Off",daily_limit:"Daily limit reached",provider_limit:"Geoapify rate limit reached",network_error:"Geoapify network timeout",bad_request:"Geoapify rejected the request",provider_error:"Geoapify service error",invalid_response:"Invalid provider response",lookup_error:"Location lookup failed internally",no_match:"No place match",no_gps:"No GPS"};const issues=Object.entries(placeStats).filter(([k])=>reason[k]).map(([k,v])=>reason[k]+": "+v);importStatus.textContent=processed+" checked · "+(placeStats.resolved||0)+" place names resolved · "+(placeStats.already_named||0)+" already named"+(issues.length?" · "+issues.join(" · "):"")+(failed?" · "+failed+" original metadata read failures":"")+".";}
     }catch(error){importStatus.textContent=error.message;}finally{importBtn.disabled=false;}
   };
}
const albumHashRuns=new Set();
function renderAlbumHashControl(album){
 const menu=document.getElementById("albumDetailActions");if(!menu)return;
 let button=document.getElementById("albumHashBackfill");
 if(!button){button=document.createElement("button");button.id="albumHashBackfill";button.type="button";const sibling=document.getElementById("memoryAlbumStoryEdit");if(sibling&&menu.contains(sibling))sibling.after(button);else menu.append(button);}
 button.hidden=!["owner","family_admin","admin"].includes(window.currentJoyfulnestUser?.role);
 button.textContent=homeText("Index existing photos","ပုံဟောင်းများ စစ်ဆေးရန်");
 button.onclick=()=>{
   const userId=window.currentJoyfulnestUser?.id,key=userId+":"+album.id;if(albumHashRuns.has(key))return;
   const dialog=document.createElement("dialog");dialog.className="album-cover-picker jn-duplicate-review";
   const heading=document.createElement("h3");heading.textContent=homeText("Index existing photos","ပုံဟောင်းများ စစ်ဆေးခြင်း");
   const note=document.createElement("p");note.textContent=homeText("Check original file hashes to prevent future duplicates. Existing photos will not be deleted.","နောက်ထပ် ပုံတူများ မဝင်လာစေရန် မူရင်းဖိုင်များကို စစ်ဆေးပါမည်။ ပုံဟောင်းများကို မဖျက်ပါ။");
   const status=document.createElement("p");status.setAttribute("role","status");
   const start=document.createElement("button");start.type="button";start.textContent=homeText("Start indexing","စတင်စစ်ဆေးမည်");
   const close=document.createElement("button");close.type="button";close.textContent=homeText("Close","ပိတ်မည်");
   const matches=document.createElement("div");matches.className="jn-duplicate-matches";const footer=document.createElement("div");footer.className="jn-duplicate-footer";footer.append(start,close);
   let cancelled=false;close.onclick=()=>dialog.close();dialog.addEventListener("close",()=>{cancelled=true;dialog.remove();});
   start.onclick=async()=>{
     if(albumHashRuns.has(key))return;
     matches.replaceChildren();albumHashRuns.add(key);start.disabled=true;let cursor=null,indexed=0,duplicates=0,failed=0,skipped=0;
     const summary=()=>homeText("Indexed: ","စစ်ဆေးပြီး: ")+indexed+" · "+homeText("Duplicates: ","ပုံတူ: ")+duplicates+" · "+homeText("Failed: ","မအောင်မြင်: ")+failed+" · "+homeText("Skipped: ","ကျော်ခဲ့: ")+skipped;
     try{do{
       if(cancelled||window.currentJoyfulnestUser?.id!==userId)return;
       const result=await window.JoyfulnestAPI.request("/memory-albums/hash-backfill",{method:"POST",body:{albumId:album.id,cursor}});
       for(const pair of result.duplicatePairs||[]){const card=document.createElement("section");card.className="jn-duplicate-card";const row=document.createElement("div");row.className="jn-duplicate-pair";for(const id of [pair.keepId,pair.mediaId]){const img=document.createElement("img");img.src="/api/memories/"+encodeURIComponent(id)+"/thumbnail";img.loading="lazy";const tile=document.createElement("div");const caption=document.createElement("small");caption.textContent=id===pair.keepId?homeText("Keep original","မူရင်းပုံ"):homeText("Duplicate","ပုံတူ");tile.append(caption,img);row.append(tile);}const del=document.createElement("button");del.type="button";del.textContent=homeText("Merge & remove duplicate","ပုံတူကို ပေါင်းပြီး ဖယ်ရှားမည်");del.disabled=true;del.onclick=async()=>{if(!confirm(homeText("Merge comments and reactions into the original, then remove the duplicate?","မှတ်ချက်နှင့် တုံ့ပြန်မှုများကို မူရင်းပုံသို့ ပေါင်းပြီး ပုံတူကို ဖယ်ရှားမည်လား။")))return;del.disabled=true;try{await window.JoyfulnestAPI.request("/memory-albums/merge-duplicate",{method:"POST",body:{mediaId:pair.mediaId,keepId:pair.keepId}});card.replaceChildren(document.createTextNode(homeText("Merged; duplicate cleanup queued","ပေါင်းပြီးပါပြီ။ ပုံတူဖယ်ရှားရန် စီစဉ်ပြီး")));card.classList.add("is-deletion-requested");await loadApprovedMemories();if(activeMemoryAlbumId===album.id)openUploadedMemoryAlbum(album.id);}catch(error){del.disabled=false;alert(error.message);}};card.append(row,del);matches.append(card);}
       indexed+=result.indexed||0;duplicates+=result.duplicates||0;failed+=result.failed||0;skipped+=result.skipped||0;
       if(!result.done&&(!result.nextCursor||result.nextCursor===cursor))throw Error("Indexing cursor did not advance.");
       cursor=result.nextCursor;status.textContent=summary();
     }while(cursor!==null);
     if(!cancelled)status.textContent=homeText(failed||skipped?"Completed with exceptions. ":"Completed. ",failed||skipped?"အချို့ မအောင်မြင်ပါ။ ":"ပြီးပါပြီ။ ")+summary();
     }catch(error){status.textContent=summary()+" · "+error.message;}
     finally{albumHashRuns.delete(key);start.disabled=false;for(const button of matches.querySelectorAll(".jn-duplicate-card>button"))button.disabled=false;start.textContent=homeText("Run again","ထပ်မံစစ်ဆေးမည်");}
   };
   dialog.append(heading,note,status,matches,footer);document.body.append(dialog);dialog.showModal();
 };
}
function openUploadedMemoryAlbum(albumId){
 if(window.JNMemoriesApp?.openAlbum){
   void window.JNMemoriesApp.openAlbum(albumId);
   return;
 }
 const sourceGallery=document.getElementById("approvedMemoryGallery");
 const detail=document.getElementById("memoryAlbumDetailInline");
 const book=document.getElementById("memory-book-modal");
 if(!sourceGallery||!detail||!book)return;
 const albums=sourceGallery._memoryAlbums||[];
 const album=albums.find(entry=>entry.id===albumId);
 if(!album)return;
 if(location.hash!=="#family/memories/album/"+encodeURIComponent(albumId))history.pushState(null,"","#family/memories/album/"+encodeURIComponent(albumId));
 activeMemoryAlbumId=albumId;activeMemoryAlbum=album;
 activeMemoryAlbumItems=resolveBoundMemoryAlbumItems(album,sourceGallery);
 const liveItems = sourceGallery._memoryGroups?.get(album.id) || [];
 const videos = liveItems.filter(isMemoryVideo).length;
 const hero=document.getElementById("memoryAlbumStory");
 const photos=liveItems.filter(p=>p.mediaType==="image");
 const cover=photos.find(p=>p.id===album.coverMediaId)||sortMemoryBookItems(photos)[0];
 hero.style.setProperty("--album-cover","none");
 const coverToken=Symbol();hero._coverToken=coverToken;
 if(cover){const base="/api/memories/"+encodeURIComponent(cover.id);const sources=[base+"/viewer",base+"/thumbnail"];const probe=new Image();let next=0;probe.onload=()=>{if(hero._coverToken===coverToken)hero.style.setProperty("--album-cover","url("+JSON.stringify(probe.src)+")");};probe.onerror=()=>{if(hero._coverToken===coverToken&&next<sources.length)probe.src=sources[next++];};probe.src=sources[next++];}
 window.JoyfulnestCrop.background(hero,cover?.id===album.coverMediaId?album.coverCrop:null);
 const change=document.getElementById("albumCoverChange");
 change.hidden=!photos.length;
 change.onclick=()=>{
   const dialog=document.createElement("dialog");dialog.className="album-cover-picker";
   const heading=document.createElement("h3");heading.textContent="Choose album cover";
   const close=document.createElement("button");close.type="button";close.textContent="Close";close.onclick=()=>dialog.close();
   const grid=document.createElement("div");grid.className="album-cover-options";
   for(const p of photos){const b=document.createElement("button");b.type="button";b.setAttribute("aria-label",p.caption||"Choose photo");const img=document.createElement("img");img.src=p.thumbnailUrl||p.viewerUrl||p.contentUrl;img.loading="lazy";img.alt=p.caption||"";b.append(img);b.onclick=async()=>{if(grid.dataset.saving)return;grid.dataset.saving="1";try{const crop=await window.JoyfulnestCrop.edit(p.viewerUrl||p.contentUrl||p.thumbnailUrl,{ratio:Math.max(1,hero.clientWidth/hero.clientHeight),initial:p.id===album.coverMediaId?album.coverCrop:null});if(!crop)return;await window.JoyfulnestAPI.request("/memory-albums/"+encodeURIComponent(album.id),{method:"PATCH",body:{coverMediaId:p.id,coverCrop:crop}});album.coverMediaId=p.id;album.coverCrop=crop;dialog.close();await loadApprovedMemories();openUploadedMemoryAlbum(album.id);}catch(e){alert(e.message);}finally{delete grid.dataset.saving;}};grid.append(b);}
   dialog.append(heading,close,grid);dialog.addEventListener("close",()=>dialog.remove());document.body.append(dialog);dialog.showModal();
 };

 document.getElementById("archiveYear").textContent = album.momentDate?.slice(0,4) || "—";
 document.getElementById("archiveYear").parentElement.hidden=!album.momentDate;
 const actionMenu=document.getElementById("albumDetailActions");if(actionMenu){actionMenu.open=false;actionMenu.onclick=e=>{if(e.target.closest("button"))actionMenu.open=false;};}
 document.getElementById("archivePhotos").textContent = liveItems.length - videos;
 document.getElementById("archiveVideos").textContent = videos;
 document.getElementById("memoryAlbumStoryTitle").textContent = album.name;
 document.getElementById("memoryAlbumStoryNotes").textContent = album.aboutNotes || album.story || album.description || "";
 document.getElementById("memoryAlbumStoryDate").textContent = album.momentDate ? formatAlbumDate(album.momentDate) : "";
 renderAlbumMetadata(album);
 renderAlbumHashControl(album);
 document.getElementById("memoryAlbumStoryEdit").onclick = () => showAlbumEditor(album);
 document.getElementById("memoryAlbumsOverview").hidden=true;
 document.getElementById("memoryAlbumsHeading").hidden=true;
 book.hidden=true;
 renderMemoryAlbumDetailPhotos();
 detail.hidden=false;
 document.getElementById("memoryAlbumStoryTitle").focus({preventScroll:true});
 const back=document.getElementById("memoryAlbumDetailInlineBack");back.setAttribute("aria-label",homeText("All albums","အယ်လ်ဘမ်များသို့ ပြန်ရန်"));back.title=back.getAttribute("aria-label");
 detail.scrollIntoView({block:"start"});
 document.getElementById("memoryAlbumDetailGallery").dataset.albumId=album.id;
}
document.getElementById("memoryAlbumDetailInlineBack").addEventListener("click",()=>{
 window.JoyfulnestRooms.setURL("memories");
 document.getElementById("memoryAlbumDetailInline").hidden=true;
 document.getElementById("memory-book-modal").hidden=true;
 document.getElementById("memoryAlbumsOverview").hidden=false;
 document.getElementById("memoryAlbumsHeading").hidden=false;
 activeMemoryAlbumId=null;activeMemoryAlbum=null;activeMemoryAlbumItems=[];
 document.getElementById("memoriesPage").scrollTop=0;document.querySelector("#memoriesPage .memories-content")?.scrollTo({top:0});window.scrollTo({top:0});
});
(()=>{
 const page=document.getElementById("memoriesPage"),detail=document.getElementById("memoryAlbumDetailInline"),back=document.getElementById("memoryAlbumDetailInlineBack"),footer=document.getElementById("albumReturnFooter"),floating=document.getElementById("albumScrollReturn");
 if(!page||!detail||!back||!footer||!floating)return;
 document.body.append(floating);
 let scheduled=false;
 function sync(){
   scheduled=false;
   const active=!page.hidden&&!detail.hidden&&!!activeMemoryAlbumId;
   floating.hidden=!active;
   const viewHeight=window.visualViewport?.height||window.innerHeight;
   const footerRect=footer.getBoundingClientRect();
   const footerVisible=footerRect.top<viewHeight-80&&footerRect.bottom>0;
   const mobile=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)").matches;
   const show=active&&(mobile||back.getBoundingClientRect().bottom<72&&!footerVisible);
   floating.classList.toggle("is-visible",show);floating.setAttribute("aria-hidden",String(!show));floating.tabIndex=show?0:-1;
 }
 function update(){if(!scheduled){scheduled=true;requestAnimationFrame(sync);}}
 footer.addEventListener("click",()=>back.click());floating.addEventListener("click",()=>back.click());
 window.addEventListener("scroll",update,{capture:true,passive:true});window.addEventListener("resize",update,{passive:true});
 window.visualViewport?.addEventListener("resize",update,{passive:true});
 const observer=new MutationObserver(update);for(const el of [page,detail])observer.observe(el,{attributes:true,attributeFilter:["hidden"]});
 if(typeof ResizeObserver!=="undefined"){const resizeObserver=new ResizeObserver(update);resizeObserver.observe(detail);}
 update();
})();
// Move the existing album actions, not a duplicate, outside the scrolling cover on mobile.
(function(){
 const menu=document.getElementById("albumDetailActions"),page=document.getElementById("memoriesPage"),detail=document.getElementById("memoryAlbumDetailInline"),back=document.getElementById("memoryAlbumDetailInlineBack");
 if(!menu||!page||!detail||!back)return;
 const mobile=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)");
 function sync(){
   const floating=mobile.matches&&!page.hidden&&!detail.hidden;
   if(floating===menu.classList.contains("is-floating-album-actions"))return;
   menu.open=false;
   menu.classList.toggle("is-floating-album-actions",floating);
   if(floating)document.body.append(menu);else back.after(menu);
 }
 mobile.addEventListener("change",sync);
 const observer=new MutationObserver(sync);
 for(const el of [page,detail])observer.observe(el,{attributes:true,attributeFilter:["hidden"]});
 document.addEventListener("click",e=>{if(menu.classList.contains("is-floating-album-actions")&&menu.open&&!menu.contains(e.target))menu.open=false;});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&menu.classList.contains("is-floating-album-actions")&&menu.open){menu.open=false;menu.querySelector("summary").focus();}});
 sync();
})();
document.getElementById("memoryAlbumPhotosBack")?.addEventListener("click",()=>document.getElementById("memoryAlbumStory")?.scrollIntoView({behavior:"smooth",block:"start"}));

// Accessible full-screen memory viewer. Clicking a gallery photo opens it.
(function(){
  const gallery=document.getElementById("approvedMemoryGallery");
  if(!gallery)return;
  let items=[],activeIndex=0,viewer=null,activeGallery=gallery;
  const viewerImagePreloads=new Map();
  let v2ViewerUrl=null;
  const releaseV2ViewerUrl=()=>{if(v2ViewerUrl){URL.revokeObjectURL(v2ViewerUrl);v2ViewerUrl=null;}};
  const eligibleCard=x=>x.hasAttribute("data-jn-v2-card")?typeof x._jnV2ViewerMedia==="function":!!x._memoryItem&&!!x.querySelector("img,video");
  window.addEventListener("jn-v2-gallery-disposed",()=>{if(viewer&&items.some(x=>x.hasAttribute("data-jn-v2-card")))closeViewer(true);});
  const viewerMobileControls=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)");
  function syncViewerControls(){if(!viewer)return;const nav=viewer.querySelector(".memory-editorial-nav"),menu=viewer.querySelector(".memory-editorial-menu"),meta=viewer.querySelector(".memory-lightbox-meta");if(!nav||!menu||!meta)return;const mobile=viewerMobileControls.matches;viewer.classList.toggle("jn-viewer-mobile-controls",mobile);menu.removeAttribute("open");if(mobile)nav.append(menu);else meta.prepend(menu);}
  viewerMobileControls.addEventListener("change",syncViewerControls);
  let viewerWarmTimer=0,viewerBackfillTimer=0;
  function preloadViewerImage(src,priority="low"){
    if(!src)return Promise.reject(new Error("Missing viewer image URL"));
    const cached=viewerImagePreloads.get(src);
    if(cached){
      viewerImagePreloads.delete(src);viewerImagePreloads.set(src,cached);
      if(priority==="high"&&cached.image)cached.image.fetchPriority="high";
      return cached.promise;
    }
    const image=new Image();
    image.decoding="async";
    image.fetchPriority=priority;
    const promise=new Promise((resolve,reject)=>{
      image.onload=async()=>{
        try{if(typeof image.decode==="function")await image.decode();}catch(error){}
        resolve(image);
      };
      image.onerror=()=>{viewerImagePreloads.delete(src);reject(new Error("Unable to load memory image"));};
      image.src=src;
    });
    viewerImagePreloads.set(src,{image,promise});
    while(viewerImagePreloads.size>8)viewerImagePreloads.delete(viewerImagePreloads.keys().next().value);
    return promise;
  }
  function visiblePhotoRect(img){
    const r=img.getBoundingClientRect(),ratio=img.naturalWidth/img.naturalHeight||1;
    const w=Math.min(r.width,r.height*ratio),h=w/ratio;
    return {left:r.left+(r.width-w)/2,top:r.top+(r.height-h)/2,width:w,height:h};
  }
  function positionExpandedPhoto(){
    if(!viewer?.classList.contains("is-photo-expanded"))return;
    const img=viewer.querySelector(".memory-viewer-frame");if(!img)return;
    const vw=window.visualViewport?.width||window.innerWidth;
    const vh=window.visualViewport?.height||window.innerHeight;
    const ratio=img.naturalWidth/img.naturalHeight||1;
    const w=Math.min(vw-32,(vh-32)*ratio),h=w/ratio;
    viewer.style.setProperty("--expanded-w",Math.max(1,w)+"px");viewer.style.setProperty("--expanded-h",Math.max(1,h)+"px");
  }
  function animatePhotoBetween(img,from,to){
    if(matchMedia("(prefers-reduced-motion: reduce)").matches||!from.width||!to.width)return;
    const ghost=img.cloneNode();ghost.className="memory-transition-ghost";
    Object.assign(ghost.style,{position:"fixed",left:to.left+"px",top:to.top+"px",width:to.width+"px",height:to.height+"px",objectFit:"contain",zIndex:"2147483647",pointerEvents:"none",transformOrigin:"top left"});
    document.body.append(ghost);img.style.visibility="hidden";
    const anim=ghost.animate([{transform:"translate("+(from.left-to.left)+"px,"+(from.top-to.top)+"px) scale("+from.width/to.width+","+from.height/to.height+")"},{transform:"none"}],{duration:380,easing:"cubic-bezier(.22,.8,.2,1)"});
    const finish=()=>{ghost.remove();img.style.visibility="";};anim.onfinish=finish;anim.oncancel=finish;
  }
  function expandPhoto(){
    resetViewerCardSize();
    const img=viewer?.querySelector(".memory-viewer-frame");if(!img)return;
    const from=visiblePhotoRect(img);viewer.classList.add("is-photo-expanded");positionExpandedPhoto();
    animatePhotoBetween(img,from,visiblePhotoRect(img));
    window.addEventListener("resize",positionExpandedPhoto);
    window.addEventListener("orientationchange",positionExpandedPhoto);
  }
  function collapseExpandedPhoto(){
    const img=viewer?.querySelector(".memory-viewer-frame");if(!img)return;
    const from=visiblePhotoRect(img);viewer.classList.remove("is-photo-expanded","is-photo-collapsing");
    window.removeEventListener("resize",positionExpandedPhoto);
    window.removeEventListener("orientationchange",positionExpandedPhoto);
    animatePhotoBetween(img,from,visiblePhotoRect(img));
  }
  window.addEventListener("jn-session-change",()=>closeViewer(true));
 window.addEventListener("jn-session-expired",()=>closeViewer(true));
 function closeViewer(force=false){
 if(force!==true&&viewer?.classList.contains("is-editing-memory"))return;
 if(viewer?.classList.contains("is-photo-expanded")){
  if(force!==true){collapseExpandedPhoto();return;}
  window.removeEventListener("resize",positionExpandedPhoto);
  window.removeEventListener("orientationchange",positionExpandedPhoto);
 }
    if(viewer){releaseV2ViewerUrl();clearTimeout(viewerWarmTimer);clearTimeout(viewerBackfillTimer);viewerImagePreloads.clear();viewer.querySelector(".jn-memory-inline-host")?._disposeMemoryConversation?.();resetViewerCardSize();viewer.remove();viewer=null;document.removeEventListener("keydown",onKey);}
  }
  window.addEventListener("jn-memory-snapshot",()=>{
    if(!viewer||viewer.classList.contains("is-editing-memory")||activeGallery.dataset.source==="hub")return;
    if(items.some(x=>x.hasAttribute("data-jn-v2-card"))){closeViewer(true);return;}
    const old=items[activeIndex]?._memoryItem?.id;
    const next=[...activeGallery.querySelectorAll(".memory-photo-card")].filter(eligibleCard);
    const index=next.findIndex(x=>x._memoryItem?.id===old);
    items=next;
    if(index<0){if(!items.length){if(viewer.classList.contains("is-photo-expanded"))collapseExpandedPhoto();closeViewer();return;}activeIndex=Math.min(activeIndex,items.length-1);if(viewer.classList.contains("is-photo-expanded"))collapseExpandedPhoto();showItem();return;}
    activeIndex=index;const record=items[index]._memoryItem;
    const title=viewer.querySelector(".memory-lightbox-caption");fitMemoryTitle(title,record.caption||"",18,24,false);title.hidden=!title.textContent;
    const story=viewer.querySelector(".memory-lightbox-story");story.textContent=record.story||"";story.hidden=!story.textContent;
    viewer.querySelector(".memory-lightbox-count").textContent="MEMORY "+String(index+1).padStart(2,"0")+" / "+String(items.length).padStart(2,"0");
    viewer.querySelector(".memory-lightbox-prev").disabled=items.length<2;viewer.querySelector(".memory-lightbox-next").disabled=items.length<2;
    viewer.querySelector(".memory-lightbox-update").onclick=()=>openUpdateForm(record);
  });
  function closeUpdateForm(){const panel=viewer?.querySelector(".memory-update-panel");if(panel)panel.hidden=true;viewer?.classList.remove("is-editing-memory");}
  function openUpdateForm(record){
    if(!record)return;resetViewerCardSize();
    const panel=viewer.querySelector(".memory-update-panel");
    const form=panel.querySelector(".memory-update-form");
    const caption=panel.querySelector(".memory-update-caption");
    const album=panel.querySelector(".memory-update-album");
    caption.value=record.caption||"";
    const date=panel.querySelector("#memoryUpdateDate"),time=panel.querySelector("#memoryUpdateTime"),place=panel.querySelector("#memoryUpdateLocation"),hidden=panel.querySelector("#memoryUpdateLocationHidden");
    date.value=record.photoDate||"";time.value=record.photoTime||"";place.value=record.photoLocation||"";hidden.checked=record.locationHidden===true;
    const initial={date:date.value,time:time.value,place:place.value.trim(),hidden:hidden.checked};
    const auto=panel.querySelector("#memoryUseGpsPlace");auto.hidden=!(Number.isFinite(record.latitude)&&Number.isFinite(record.longitude));let restoreGps=false;auto.onclick=()=>{place.value="";restoreGps=true;place.focus();};
    const story=panel.querySelector(".memory-update-story");story.value=record.story||"";
    album.replaceChildren();
    (activeGallery._memoryAlbums||gallery._memoryAlbums||[]).forEach(a=>{const option=document.createElement("option");option.value=a.id;option.textContent=a.name;option.selected=a.id===record.albumId;album.append(option);});
    if(!album.options.length){const option=document.createElement("option");option.value="";option.textContent="No albums available";option.disabled=true;album.append(option);}
    panel.hidden=false;
    viewer.classList.add("is-editing-memory");
    if(!matchMedia("(max-width:620px)").matches)caption.focus({preventScroll:true});
    form.onsubmit=async event=>{
      event.preventDefault();
      const save=form.querySelector(".memory-update-save");if(save.disabled)return;save.disabled=true;save.textContent="Saving...";
      const patch={caption:caption.value.trim(),story:story.value.trim()};if(album.value)patch.albumId=album.value;
      if(date.value!==initial.date)patch.photoDate=date.value||null;
      if(time.value!==initial.time||!date.value&&initial.date)patch.photoTime=date.value?time.value||null:null;
      if(time.value&&!date.value){alert("Choose the capture date before entering time.");save.disabled=false;save.textContent="Save changes";return;}
      if(restoreGps||place.value.trim()!==initial.place)patch.photoLocation=place.value.trim();
      if(hidden.checked!==initial.hidden)patch.locationHidden=hidden.checked;
      try{
        const saved=await updateMemoryRecord(record.id,patch);
        const priorGallery=activeGallery;
        await loadApprovedMemories();
        if(priorGallery.id==="memoryAlbumDetailGallery"&&priorGallery.dataset.albumId)openUploadedMemoryAlbum(priorGallery.dataset.albumId);
        const refreshedGallery=priorGallery.id==="memoryVideosGallery"?document.getElementById("memoryVideosGallery"):priorGallery.id==="memoryAlbumDetailGallery"?document.getElementById("memoryAlbumDetailGallery"):gallery;
        activeGallery=refreshedGallery;
        const refreshed=[...refreshedGallery.querySelectorAll(".memory-photo-card")].filter(x=>!x.hasAttribute("data-jn-v2-card"));
        const next=refreshed.find(x=>x.dataset.mediaId===record.id);
        closeUpdateForm();
        if(next){if(saved?.location)next._memoryItem={...next._memoryItem,...saved.location};items=refreshed;activeIndex=items.indexOf(next);showItem();}else closeViewer();
      }catch(err){alert(err.message);}
      finally{save.disabled=false;save.textContent="Save changes";}
    };
  }
  let viewerResizeTimer=0, viewerResizeVersion=0;
  function resetViewerCardSize(){
    viewerResizeVersion++;clearTimeout(viewerResizeTimer);
    const card=viewer?.querySelector(".memory-lightbox-content");
    if(card){card.style.removeProperty("height");card.style.removeProperty("transition");}
  }
  function resizeViewerCard(change){
    const card=viewer?.querySelector(".memory-lightbox-content");
    const animate=card&&viewer.dataset.hasShownMedia==="1"&&matchMedia("(max-width:620px)").matches&&!matchMedia("(prefers-reduced-motion:reduce)").matches&&!viewer.classList.contains("is-editing-memory")&&!viewer.classList.contains("is-photo-expanded");
    if(!animate){resetViewerCardSize();change();return;}
    const from=card.getBoundingClientRect().height;
    resetViewerCardSize();const version=viewerResizeVersion;
    card.style.setProperty("transition","none","important");
    change();
    const to=card.getBoundingClientRect().height;
    if(Math.abs(to-from)<1){card.style.removeProperty("transition");return;}
    card.style.setProperty("height",from+"px","important");void card.offsetHeight;
    card.style.setProperty("transition","height 290ms cubic-bezier(.22,.75,.25,1)","important");
    card.style.setProperty("height",to+"px","important");
    viewerResizeTimer=setTimeout(()=>{if(version===viewerResizeVersion&&card.isConnected)resetViewerCardSize();},320);
  }
  function showItem(){
    if(viewer?.classList.contains("is-editing-memory"))return;
    clearTimeout(viewerWarmTimer);clearTimeout(viewerBackfillTimer);
    const owner=viewer;
    const item=items[activeIndex];if(!item)return;
    if(v2ViewerUrl)viewer.querySelector(".memory-lightbox-media").replaceChildren();
    releaseV2ViewerUrl();
    const isV2=item.hasAttribute("data-jn-v2-card");
    viewer.classList.toggle("jn-v2-readonly-viewer",isV2);
    viewer.querySelector(".memory-editorial-menu").hidden=isV2;
    if(isV2){
      closeUpdateForm();
      const request=String((Number(viewer.dataset.mediaRequest)||0)+1);viewer.dataset.mediaRequest=request;
      const live=()=>viewer===owner&&viewer.dataset.mediaRequest===request&&item.isConnected&&item._jnV2ViewerActive?.();
      const q=selector=>owner.querySelector(selector);
      const media=q(".memory-lightbox-media");media.replaceChildren();
      q(".jn-memory-inline-host")?._disposeMemoryConversation?.();q(".jn-memory-inline-host")?.remove();q(".jn-memory-share")?.remove();
      for(const selector of [".memory-lightbox-context",".memory-lightbox-story",".memory-lightbox-author",".memory-lightbox-credit",".memory-original-status"]){const el=q(selector);el.textContent="";el.hidden=true;}
      owner.classList.remove("has-location-credit");
      q(".memory-lightbox-update").onclick=null;q(".memory-lightbox-delete").onclick=null;q(".memory-lightbox-delete").hidden=true;
      const title=q(".memory-lightbox-caption");fitMemoryTitle(title,item._jnV2Caption||"",18,24,false);title.hidden=!title.textContent;
      q(".memory-lightbox-count").textContent="MEMORY "+String(activeIndex+1).padStart(2,"0")+" / "+String(items.length).padStart(2,"0");
      q(".memory-lightbox-privacy").textContent=homeText("Shared privately with your family","မိသားစုအတွင်း သီးသန့်မျှဝေထားပါသည်");
      q(".memory-lightbox-prev").disabled=items.length<2;q(".memory-lightbox-next").disabled=items.length<2;
      if(typeof item._jnV2ViewerMetadata==="function")void (async()=>{try{
        const m=await item._jnV2ViewerMetadata();if(!live())return;
        const host=q(".memory-lightbox-context");host.replaceChildren();
        const camera=[m.cameraMake,m.cameraModel].filter(Boolean).join(" · ");
        const lines=[[m.photoDate?formatAlbumDate(m.photoDate):"",formatMemoryCaptureTime(m.photoTime)].filter(Boolean).join(" · "),camera?homeText("Camera: ","ကင်မရာ: ")+camera:"",m.iso?"ISO "+m.iso:"",m.placeName?homeText("Location: ","နေရာ: ")+m.placeName:""];
        for(const value of lines){if(!value)continue;const line=document.createElement("span");line.className="memory-detail-line";line.textContent=value;host.append(line);}
        if(m.locationEdit&&typeof item._jnV2ViewerEdit==='function'){
          const panel=document.createElement('span');panel.className='jn-v2-location-editor';
          const make=(en,my,fn)=>{const b=document.createElement('button');b.type='button';b.className='auth-secondary';b.textContent=homeText(en,my);b.onclick=fn;return b;};
          const start=make('Edit location','နေရာ ပြင်ရန်',()=>{
            if(!live())return;
            const field=document.createElement('input');field.maxLength=250;field.value=m.placeName||'';field.placeholder=homeText('Place name','နေရာအမည်');field.setAttribute('aria-label',field.placeholder);
            const privacy=document.createElement('input');privacy.type='checkbox';privacy.checked=m.locationEdit.hidden;
            const label=document.createElement('label');label.append(privacy,document.createTextNode(homeText(' Hide location',' နေရာ ဖျောက်ရန်')));
            const message=document.createElement('span');message.setAttribute('role','status');
            const cancel=make('Cancel','မလုပ်တော့ပါ',()=>panel.replaceChildren(start));
            const save=make('Save','သိမ်းရန်',async()=>{
              if(!live()||save.disabled)return;
              const edit={};const place=field.value.trim();if(place&&place!==m.placeName)edit.placeName=place;if(privacy.checked!==m.locationEdit.hidden)edit.hidden=privacy.checked;
              if(!Object.keys(edit).length){panel.replaceChildren(start);return;}
              save.disabled=cancel.disabled=field.disabled=privacy.disabled=true;
              try{await item._jnV2ViewerEdit(edit);if(live())showItem();}
              catch{if(live()){message.textContent=homeText('Save not confirmed. Reopen to verify.','သိမ်းဆည်းမှု မသေချာပါ။ ပြန်ဖွင့်၍ စစ်ဆေးပါ။');cancel.disabled=false;}}
            });
            panel.replaceChildren(field,label,save,cancel,message);field.focus();
          });panel.append(start);host.append(panel);
        }
        host.hidden=!host.childElementCount;
      }catch{}})();
      const status=q(".memory-original-status");status.hidden=false;status.textContent=homeText("Loading photo…","ဓာတ်ပုံ ရယူနေပါသည်…");
      (async()=>{let url=null;try{const blob=await item._jnV2ViewerMedia();if(!live())return;if(!blob?.size||!/^image\/(webp|jpeg)$/.test(blob.type))throw Error("Invalid viewer image");url=URL.createObjectURL(blob);const img=new Image();img.src=url;await img.decode();if(!live())return;v2ViewerUrl=url;url=null;img.className="memory-viewer-frame";img.alt=item._jnV2Caption||"Family memory";owner.style.setProperty("--memory-photo-ratio",String(img.naturalWidth/img.naturalHeight||1.5));media.replaceChildren(img);status.hidden=true;}catch{if(live())status.textContent=homeText("Photo unavailable","ဓာတ်ပုံ မရနိုင်ပါ");}finally{if(url)URL.revokeObjectURL(url);}})();
      return;
    }
    closeUpdateForm();
    viewer.querySelector(".memory-editorial-menu")?.removeAttribute("open");
    const media=viewer.querySelector(".memory-lightbox-media");
    const element=item.querySelector("img,video");
    const source=element?.dataset.originalSrc||element?.src;
    const record=item._memoryItem;
    const viewerSource=element?.dataset.viewerSrc||record?.viewerUrl||source||record?.contentUrl||record?.legacyContentUrl;
    const isVideo=item.classList.contains("memory-video-item")||record?.mediaType==="video";
    const requestId=String((Number(viewer.dataset.mediaRequest)||0)+1);
    viewer.dataset.mediaRequest=requestId;
    const statusNode=viewer.querySelector(".memory-original-status");statusNode.hidden=true;statusNode.textContent="";
    const checkOriginal=async()=>{if(!record?.id)return;try{const response=await fetch("/api/memories/"+encodeURIComponent(record.id)+"/original-status",{credentials:"same-origin",cache:"no-store"});if(!response.ok)return;const result=await response.json();if(viewer!==owner||viewer?.dataset.mediaRequest!==requestId)return;const message=originalMemoryMessage(result.status);resizeViewerCard(()=>{statusNode.textContent=message;statusNode.hidden=!message;});}catch{}};
    const showMissing=()=>{void checkOriginal();if(viewer!==owner||viewer?.dataset.mediaRequest!==requestId)return;resizeViewerCard(()=>{media.replaceChildren(storageText("p",storageT("Preview unavailable","ပုံကြိုကြည့်ရန် မရနိုင်သေးပါ"),"memory-preview-unavailable"));updateDetails();});};
    const updateDetails=()=>{
    viewer.querySelector(".memory-lightbox-count").textContent="MEMORY "+String(activeIndex+1).padStart(2,"0")+" / "+String(items.length).padStart(2,"0");
    viewer.querySelector(".memory-lightbox-privacy").textContent=homeText("Shared privately with your family","မိသားစုအတွင်း သီးသန့်မျှဝေထားပါသည်");
    const metaHost=viewer.querySelector(".memory-lightbox-meta");let conversation=metaHost.querySelector(".jn-memory-inline-host");if(!conversation){conversation=document.createElement("div");conversation.className="jn-memory-inline-host";metaHost.append(conversation);}mountMemoryConversation(record,conversation);let share=viewer.querySelector(".jn-memory-share");if(!share){share=document.createElement("button");share.type="button";share.className="auth-secondary jn-memory-share";conversation.before(share)}const fromHub=activeGallery.dataset.source==="hub";share.hidden=fromHub&&!record?.albumId;share.textContent=fromHub?homeText("View original album","မူရင်းအယ်လ်ဘမ် ကြည့်ရန်"):homeText("Share to Living Room","Living Room သို့ မျှဝေရန်");share.onclick=()=>{if(fromHub){closeViewer();if(viewer)closeViewer();void showMemories({albumId:record.albumId});}else shareMemoryToHub(record);};
    const title=viewer.querySelector(".memory-lightbox-caption");fitMemoryTitle(title,record?.caption||"",18,24,false);title.hidden=!title.textContent;
    const story=viewer.querySelector(".memory-lightbox-story");story.textContent=record?.story||"";story.hidden=!story.textContent;
    const meta=viewer.querySelector(".memory-lightbox-context");meta.replaceChildren();
    const addLine=(value,cls="")=>{if(!value)return;const line=document.createElement("span");line.className="memory-detail-line "+cls;line.textContent=value;meta.append(line);};
    addLine([record?.photoDate?formatAlbumDate(record.photoDate):"",formatMemoryCaptureTime(record?.photoTime)].filter(Boolean).join(" · "));
    const hasGPS=Number.isFinite(record?.latitude)&&Number.isFinite(record?.longitude);
    const place=record?.locationHidden?"":record?.photoLocation?[record.photoLocation,record.locationArea].filter(Boolean).join(" · "):hasGPS?"Location not named":"";
    addLine(place,"memory-detail-place");
    meta.hidden=!meta.childElementCount;
    const credit=viewer.querySelector(".memory-lightbox-credit");credit.replaceChildren();
    if(record?.locationSource==="geoapify"&&!record?.locationHidden){const geo=document.createElement("a");geo.href="https://www.geoapify.com/";geo.textContent="Geoapify";geo.target="_blank";geo.rel="noopener noreferrer";const osm=document.createElement("a");osm.href="https://www.openstreetmap.org/copyright";osm.textContent="© OpenStreetMap contributors";osm.target="_blank";osm.rel="noopener noreferrer";credit.append(geo," · ",osm);}
    credit.hidden=!credit.childElementCount;
    viewer.classList.toggle("has-location-credit",!credit.hidden);
    const author=viewer.querySelector(".memory-lightbox-author");author.textContent=record?.contributorName?homeText("Added by ","တင်သူ ") + record.contributorName:"";author.hidden=!author.textContent;
    viewer.querySelector(".memory-lightbox-update").onclick=()=>{viewer.querySelector(".memory-editorial-menu")?.removeAttribute("open");openUpdateForm(record);};
    viewer.querySelector(".memory-lightbox-delete").hidden=!canDeleteOwnedMemory(record?.contributorId);
    viewer.querySelector(".memory-lightbox-delete").onclick=async()=>{if(!record)return;try{if(await deleteMemoryRecord(record.id,record.albumId))closeViewer();}catch(err){alert(err.message);}};
    viewer.querySelector(".memory-lightbox-prev").disabled=items.length<2;
    viewer.querySelector(".memory-lightbox-next").disabled=items.length<2;
    };
    if(isVideo){
      resizeViewerCard(()=>{viewer.style.setProperty("--memory-photo-ratio","1.7777778");updateDetails();});
      const video=document.createElement("video");video.src=source||record?.contentUrl||record?.legacyContentUrl||"";
      video.addEventListener("loadedmetadata",()=>{if(viewer===owner&&viewer?.dataset.mediaRequest===requestId&&video.videoHeight)resizeViewerCard(()=>viewer.style.setProperty("--memory-photo-ratio",String(video.videoWidth/video.videoHeight)));},{once:true});
      video.onerror=()=>{if(record?.legacyContentUrl&&!video.dataset.legacyFallback){video.dataset.legacyFallback="1";video.src=record.legacyContentUrl;}else showMissing();};
      video.controls=true;video.autoplay=true;video.playsInline=true;
      video.addEventListener("loadeddata",()=>{if(viewer===owner&&viewer?.dataset.mediaRequest===requestId)resizeViewerCard(()=>media.replaceChildren(video));},{once:true});
      if(!media.querySelector("video"))resizeViewerCard(()=>media.replaceChildren(video));
    }else{
      // Use exactly one visible image element. The fixed viewport frame keeps
      // portrait and landscape dimensions from changing the viewer layout.
      let current=media.querySelector("img.memory-viewer-frame");
      if(current)current.className="memory-viewer-frame";else updateDetails();
      Array.from(media.children).forEach(child=>{
        if(child!==current)child.remove();
      });

      const displayNextImage=async()=>{
        let nextImage;
        try{
          nextImage=await preloadViewerImage(viewerSource,"high");
        }catch(error){
          if(record?.legacyContentUrl&&source!==record.legacyContentUrl){
            try{nextImage=await preloadViewerImage(record.legacyContentUrl,"high");}
            catch(fallbackError){showMissing();return;}
          }else{showMissing();return;}
        }
        if(viewer!==owner||viewer.dataset.mediaRequest!==requestId||viewer.classList.contains("is-editing-memory"))return;
        if(!record?.viewerDriveFileId&&Math.max(nextImage.naturalWidth,nextImage.naturalHeight)>1920){viewerBackfillTimer=setTimeout(()=>{if(viewer===owner&&viewer.dataset.mediaRequest===requestId&&!viewer.classList.contains("is-editing-memory"))backfillMemoryViewerImage(record,nextImage,element);},1800);}

        // A cached image that is already on screen needs no transition.
        if(nextImage===current&&current?.isConnected){
          current.className="memory-viewer-frame";
          resizeViewerCard(updateDetails);
          viewer.dataset.hasShownMedia="1";
          return;
        }

        // Keep the old photo visible until the decoded replacement is ready.
        // Swap in the same frame without an artificial delay or blank fade.
        resizeViewerCard(()=>{
        viewer.style.setProperty("--memory-photo-ratio",String(nextImage.naturalWidth/nextImage.naturalHeight||1.5));
        nextImage.alt="Family memory "+(activeIndex+1);
        nextImage.className="memory-viewer-frame";
        media.replaceChildren(nextImage);updateDetails();
        });
        viewer.dataset.hasShownMedia="1";
      };
      displayNextImage().then(()=>{
        if(viewer!==owner||viewer.dataset.mediaRequest!==requestId)return;
        const connection=navigator.connection;
        if(connection?.saveData||/^(slow-2g|2g)$/.test(connection?.effectiveType||""))return;
        viewerWarmTimer=setTimeout(()=>{
          if(viewer!==owner||viewer.dataset.mediaRequest!==requestId||viewer.classList.contains("is-editing-memory"))return;
          const seen=new Set([viewerSource]);
          const offsets=viewer.dataset.navigationDirection==="prev"?[-1,1]:[1,-1];
          for(const offset of offsets){
            const adjacent=items[(activeIndex+offset+items.length)%items.length];
            if(!adjacent||adjacent===item||adjacent.classList.contains("memory-video-item")||adjacent._memoryItem?.mediaType==="video")continue;
            const adjacentMedia=adjacent.querySelector("img"),adjacentRecord=adjacent._memoryItem;
            const adjacentSource=adjacentMedia?.dataset.viewerSrc||adjacentRecord?.viewerUrl;
            if(adjacentSource&&!seen.has(adjacentSource)){seen.add(adjacentSource);preloadViewerImage(adjacentSource,"low").catch(()=>{});}
          }
        },100);
      }).catch(()=>{});
    }
  }
  function onKey(event){
    if(!viewer)return;
    if(viewer.classList.contains("is-editing-memory")){if(event.key==="Escape")event.preventDefault();return;}
    if(viewer.classList.contains("is-photo-expanded")){if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Escape"].includes(event.key))event.preventDefault();if(event.key==="Escape")collapseExpandedPhoto();return;}
    if(event.key==="Escape"){closeViewer();return;}
    if(event.target?.closest?.("textarea,input,select,[contenteditable=true]"))return;
    if(event.key==="ArrowRight"){viewer.dataset.navigationDirection="next";activeIndex=(activeIndex+1)%items.length;showItem();}
    if(event.key==="ArrowLeft"){viewer.dataset.navigationDirection="prev";activeIndex=(activeIndex-1+items.length)%items.length;showItem();}
  }
  function activateAlbumCard(event){
    const albumCard=event.target.closest(".memory-uploaded-album-card");if(!albumCard)return false;
    if(event.type==="keydown"&&event.key!=="Enter"&&event.key!==" ")return false;
    if(event.type==="keydown")event.preventDefault();
    openUploadedMemoryAlbum(albumCard.dataset.albumId);return true;
  }
  gallery.addEventListener("keydown",event=>activateAlbumCard(event));
  const albumDetailBack=document.getElementById("memoryAlbumDetailInlineBack");
  if(albumDetailBack)albumDetailBack.addEventListener("click",()=>{
    document.getElementById("memoryAlbumDetailInline").hidden=true;
    document.getElementById("memoryAlbumsOverview").hidden=false;
    document.getElementById("memoryAlbumsHeading").hidden=false;
  });
  const albumsGallery=document.getElementById("memoryAlbumsGallery");
  if(albumsGallery){albumsGallery.addEventListener("click",event=>activateAlbumCard(event));albumsGallery.addEventListener("keydown",event=>activateAlbumCard(event));}
  function handleMemoryGalleryClick(event){
    if(viewer?.classList.contains("is-editing-memory"))return;
    const sourceGallery=event.currentTarget;
    const albumCard=event.target.closest(".memory-uploaded-album-card");
    if(albumCard){activateAlbumCard(event);return;}
    if(event.target.closest("video,.memory-video-play,.memory-item-actions"))return;
    const card=event.target.closest(".memory-photo-card");
    if(!card||!eligibleCard(card))return;
    const media=card.querySelector("img,video");if(!media)return;
    activeGallery=sourceGallery;
    items=[...sourceGallery.querySelectorAll(".memory-photo-card")].filter(eligibleCard);
    activeIndex=items.indexOf(card);
    if(viewer&&!viewer.isConnected)closeViewer(true);
    if(!viewer){
      viewer=document.createElement("div");viewer.className="memory-lightbox";viewer.setAttribute("role","dialog");viewer.setAttribute("aria-modal","true");viewer.setAttribute("aria-label","Family photo viewer");
      viewer.innerHTML='<div class="memory-lightbox-content"><button class="memory-lightbox-close" type="button" aria-label="Close"><svg class="jn-control-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button><div class="memory-lightbox-media"></div><div class="memory-lightbox-meta"><details class="memory-editorial-menu"><summary aria-label="Photo options"><svg class="jn-control-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/></svg></summary><div class="memory-editorial-menu-list"><button class="memory-lightbox-update" type="button">✎ <span>Update info</span></button></div></details><button class="memory-lightbox-delete" type="button" aria-label="Delete" style="background:transparent;color:inherit;border:0;padding:10px;min-width:44px;min-height:44px"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button><span class="memory-lightbox-caption"></span><span class="memory-lightbox-context"></span><p class="memory-lightbox-story" hidden></p><small class="memory-lightbox-author" hidden></small><span class="memory-lightbox-count"></span><p class="memory-original-status" role="status" hidden></p><div class="memory-lightbox-privacy"></div></div></div><small class="memory-lightbox-credit memory-map-credit" hidden></small><div class="memory-editorial-nav"><button class="jn-viewer-bottom-close" type="button" aria-label="Close" title="Close"><svg class="jn-control-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button><button class="memory-lightbox-prev" type="button" aria-label="Previous photo"><svg class="jn-control-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button><button class="memory-lightbox-next" type="button" aria-label="Next photo"><svg class="jn-control-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></div><div class="memory-update-panel" hidden><form class="memory-update-form"><div class="memory-update-heading"><span class="memory-update-kicker">MEMORY DETAILS</span><strong>Update info</strong><button class="memory-update-dismiss" type="button" aria-label="Close form">×</button></div><label for="memoryUpdateCaption">Caption / Title (optional)</label><textarea id="memoryUpdateCaption" class="memory-update-caption" rows="3" maxlength="500" placeholder="Write something about this memory..."></textarea><label for="memoryUpdateStory">Story (optional)</label><textarea id="memoryUpdateStory" class="memory-update-story" rows="5" maxlength="5000" placeholder="Tell the story behind this memory..."></textarea><div class="memory-metadata-fields"><label for="memoryUpdateDate">Date taken</label><input id="memoryUpdateDate" type="date"><label for="memoryUpdateTime">Time taken (local camera time)</label><input id="memoryUpdateTime" type="time" step="1"><label for="memoryUpdateLocation">Location</label><input id="memoryUpdateLocation" maxlength="250" placeholder="Place, city, country"><button id="memoryUseGpsPlace" type="button" class="memory-update-cancel" hidden>Use automatic GPS location</button><label class="memory-location-privacy"><input id="memoryUpdateLocationHidden" type="checkbox"> Hide location from family gallery</label></div><label for="memoryUpdateAlbum">Album</label><select id="memoryUpdateAlbum" class="memory-update-album"></select><div class="memory-update-form-actions"><button type="button" class="memory-update-cancel">Cancel</button><button type="submit" class="memory-update-save">Save changes</button></div></form></div>';
      albumLocalized(viewer.querySelector(".memory-lightbox-update span"),"Update info","အချက်အလက် ပြင်ရန်");
      viewer.querySelector(".memory-lightbox-delete").setAttribute("aria-label",homeText("Delete","ဖျက်ရန်"));viewer.querySelector(".memory-lightbox-delete").title=homeText("Delete","ဖျက်ရန်");
      viewer.addEventListener("click",e=>{
        if(!viewer||viewer.classList.contains("is-editing-memory"))return;
        if(e.target===viewer||e.target.closest(".memory-lightbox-close,.jn-viewer-bottom-close")){closeViewer();return;}
        if(!viewer.classList.contains("is-editing-memory")&&e.target.closest(".memory-lightbox-media")?.querySelector("img.memory-viewer-frame")){if(viewer.classList.contains("is-photo-expanded"))collapseExpandedPhoto();else expandPhoto();}
      });
      viewer.querySelector(".memory-lightbox-prev").addEventListener("click",()=>{if(viewer.classList.contains("is-editing-memory"))return;viewer.dataset.navigationDirection="prev";activeIndex=(activeIndex-1+items.length)%items.length;showItem();});
      viewer.querySelector(".memory-lightbox-next").addEventListener("click",()=>{if(viewer.classList.contains("is-editing-memory"))return;viewer.dataset.navigationDirection="next";activeIndex=(activeIndex+1)%items.length;showItem();});
      let swipeStart=null;
      const viewerMedia=viewer.querySelector(".memory-lightbox-media");
      viewerMedia.addEventListener("pointerdown",e=>{if(items.length<2||viewer.classList.contains("is-editing-memory")||viewer.classList.contains("is-photo-expanded")||!e.isPrimary)return;swipeStart={x:e.clientX,y:e.clientY};});
      viewerMedia.addEventListener("pointerup",e=>{if(!swipeStart||!e.isPrimary){swipeStart=null;return;}const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;swipeStart=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){viewer.dataset.navigationDirection=dx<0?"next":"prev";activeIndex=(activeIndex+(dx<0?1:-1)+items.length)%items.length;showItem();}});
      viewerMedia.addEventListener("pointercancel",()=>{swipeStart=null;});
      for(const selector of [".memory-update-dismiss",".memory-update-form-actions .memory-update-cancel"]){
        viewer.querySelector(selector).addEventListener("click",event=>{event.preventDefault();event.stopPropagation();closeUpdateForm();});
      }

      viewer.querySelector(".memory-lightbox-content").append(viewer.querySelector(".memory-update-panel"));
      document.body.append(viewer);syncViewerControls();document.addEventListener("keydown",onKey);
    }
    showItem();
  }
  for(const host of [gallery,document.getElementById("memoryAlbumDetailGallery"),document.getElementById("memoryVideosGallery"),document.getElementById("memorySearchGrid"),document.getElementById("onThisDayGrid")])host?.addEventListener("keydown",event=>{if(event.target.matches(".memory-photo-card")&&["Enter"," "].includes(event.key)){event.preventDefault();handleMemoryGalleryClick(event);}});
  window.JoyfulnestOpenSharedMemory=async id=>{const result=await window.JoyfulnestAPI.request("/memories?mediaId="+encodeURIComponent(id));const record=result.memories?.[0];if(!record||record.id!==id)throw Error(homeText("Memory unavailable","အမှတ်တရ ကြည့်၍မရပါ"));const source=document.createElement("div"),card=document.createElement("article"),img=document.createElement("img");source.dataset.source="hub";card.className="memory-photo-card";card._memoryItem=record;img.dataset.originalSrc=record.contentUrl;img.dataset.viewerSrc=record.viewerUrl||record.contentUrl;card.append(img);source.append(card);handleMemoryGalleryClick({target:card,currentTarget:source});};
  gallery.addEventListener("click",handleMemoryGalleryClick);
  document.getElementById("memoryAlbumDetailGallery")?.addEventListener("click",handleMemoryGalleryClick);
  document.getElementById("memoryVideosGallery")?.addEventListener("click",handleMemoryGalleryClick);
  document.getElementById("memorySearchGrid")?.addEventListener("click",handleMemoryGalleryClick);document.getElementById("onThisDayGrid")?.addEventListener("click",handleMemoryGalleryClick);
})();

function waitForMediaEvent(element,successEvent,failureEvent,timeoutMs=8000){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const cleanup=()=>{
   clearTimeout(timer);
   element.removeEventListener(successEvent,onSuccess);
   element.removeEventListener(failureEvent,onFailure);
  };
  const finish=(error)=>{
   if(settled)return;
   settled=true;cleanup();
   error?reject(error):resolve();
  };
  const onSuccess=()=>finish(null);
  const onFailure=()=>finish(new Error("Media could not be decoded for its preview."));
  const timer=setTimeout(()=>finish(new Error("Media preview generation timed out.")),timeoutMs);
  element.addEventListener(successEvent,onSuccess,{once:true});
  element.addEventListener(failureEvent,onFailure,{once:true});
 });
}
async function encodeMemoryThumbnail(canvas){
 const qualities=[.84,.80,.76,.72];
 const maxEdges=[320,320,280,240];
 const output=document.createElement("canvas");
 try{
  for(let i=0;i<maxEdges.length;i++){
   const edge=maxEdges[i],scale=Math.min(1,edge/Math.max(canvas.width,canvas.height));
   output.width=Math.max(1,Math.round(canvas.width*scale));
   output.height=Math.max(1,Math.round(canvas.height*scale));
   const context=output.getContext("2d",{alpha:false});
   if(!context)return null;
   context.drawImage(canvas,0,0,output.width,output.height);
   const blob=await new Promise(resolve=>{
    let settled=false;
    const timer=setTimeout(()=>{settled=true;resolve(null);},5000);
    try{
     output.toBlob(result=>{if(!settled){settled=true;clearTimeout(timer);resolve(result);}},"image/jpeg",qualities[i]);
    }catch(error){clearTimeout(timer);resolve(null);}
   });
   if(blob&&blob.type==="image/jpeg"&&blob.size<=450*1024)return blob;
  }
  return null;
 }finally{output.width=output.height=1;}
}
async function createMemoryThumbnail(file){
 const fileMime=memoryFileMime(file),videoFile=fileMime.startsWith("video/");if(!videoFile&&!fileMime.startsWith("image/"))return null;
 const url=URL.createObjectURL(file);
 let el;
 const canvas=document.createElement("canvas");
 try{
  if(videoFile){
   el=document.createElement("video");el.muted=true;el.playsInline=true;el.preload="auto";
   const metadataReady=waitForMediaEvent(el,"loadedmetadata","error",12000);el.src=url;
   await metadataReady;
   const duration=Number.isFinite(el.duration)?el.duration:0;
   const target=duration>.2?Math.min(1,Math.max(.1,duration*.15)):0;
   if(target>0){
    const seekReady=waitForMediaEvent(el,"seeked","error",8000);
    try{el.currentTime=target;await seekReady;}
    catch(error){if(el.readyState<2)await waitForMediaEvent(el,"loadeddata","error",8000);}
   }
   if(el.readyState<2)await waitForMediaEvent(el,"loadeddata","error",10000);
  }else{
   el=new Image();const imageReady=waitForMediaEvent(el,"load","error",10000);el.src=url;await imageReady;
  }
  const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight;
  if(!w||!h)return null;
  const scale=Math.min(1,320/Math.max(w,h));
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const context=canvas.getContext("2d",{alpha:false});if(!context)return null;
  context.drawImage(el,0,0,canvas.width,canvas.height);
  const blob=await encodeMemoryThumbnail(canvas);
  return blob?new File([blob],"thumbnail.jpg",{type:"image/jpeg"}):null;
 }finally{
  canvas.width=canvas.height=1;
  if(el&&el.tagName==="VIDEO"){el.removeAttribute("src");el.load();}
  URL.revokeObjectURL(url);
 }
}
async function createMemoryViewerImage(file){
 const mime=memoryFileMime(file);
 if(!mime.startsWith("image/"))return null;
 const url=URL.createObjectURL(file);
 const canvas=document.createElement("canvas");
 try{
  const image=new Image();
  const ready=waitForMediaEvent(image,"load","error",12000);
  image.src=url;
  await ready;
  const width=image.naturalWidth,height=image.naturalHeight;
  if(!width||!height)return null;
  const scale=Math.min(1,1600/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*scale));
  canvas.height=Math.max(1,Math.round(height*scale));
  const context=canvas.getContext("2d",{alpha:false});
  if(!context)return null;
  context.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.90,.86,.82,.78]){
   const blob=await new Promise(resolve=>{
    let settled=false;
    const timer=setTimeout(()=>{settled=true;resolve(null);},6000);
    try{canvas.toBlob(result=>{if(!settled){settled=true;clearTimeout(timer);resolve(result);}},"image/jpeg",quality);}
    catch(error){clearTimeout(timer);resolve(null);}
   });
   if(blob&&blob.type==="image/jpeg"&&blob.size<=1024*1024)return new File([blob],"viewer.jpg",{type:"image/jpeg"});
  }
  return null;
 }finally{canvas.width=canvas.height=1;URL.revokeObjectURL(url);}
}


async function backfillMemoryViewerImage(record,image,element){
 if(!record?.id||record.viewerDriveFileId||record.viewerImagePending||record.viewerCacheAttempted||!image?.naturalWidth)return;
 record.viewerCacheAttempted=true;
 record.viewerImagePending=true;
 try{
  const width=image.naturalWidth,height=image.naturalHeight;
  const scale=Math.min(1,1920/Math.max(width,height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(width*scale));
  canvas.height=Math.max(1,Math.round(height*scale));
  const context=canvas.getContext("2d",{alpha:false});
  if(!context)return;
  context.drawImage(image,0,0,canvas.width,canvas.height);
  let file=null;
  for(const quality of [.88,.84,.8,.76]){
   const blob=await new Promise(resolve=>{
    let settled=false;
    const timer=setTimeout(()=>{settled=true;resolve(null);},6000);
    try{canvas.toBlob(value=>{if(!settled){settled=true;clearTimeout(timer);resolve(value);}},"image/jpeg",quality);}
    catch(error){clearTimeout(timer);resolve(null);}
   });
   if(blob&&blob.type==="image/jpeg"&&blob.size<=1024*1024){file=new File([blob],"viewer.jpg",{type:"image/jpeg"});break;}
  }
  if(!file)return;
  const form=new FormData();form.append("viewerImage",file,"viewer.jpg");
  const response=await fetch("/api/memories/"+encodeURIComponent(record.id)+"/viewer",{method:"POST",credentials:"same-origin",body:form});
  const result=await response.json().catch(()=>({}));
  if(response.ok&&result.viewerUrl){
   record.viewerUrl=result.viewerUrl;
   if(element)element.dataset.viewerSrc=result.viewerUrl;
  }
 }catch(error){
  // Keep the original image as a safe fallback; retry on a later open.
 }finally{record.viewerImagePending=false;}
}

function formatMemoryFileSize(bytes){
 const size=Number(bytes)||0;
 if(size<1024*1024)return Math.max(1,Math.round(size/1024))+" KB";
 return (size/(1024*1024)).toFixed(size>=100*1024*1024?0:1)+" MB";
}
function memoryFileMime(file){
 const supplied=String(file?.type||"").toLowerCase();
 const name=String(file?.name||"").toLowerCase();
 const ext=name.includes(".")?name.slice(name.lastIndexOf(".")+1):"";
 const types={mov:"video/quicktime",mp4:"video/mp4",m4v:"video/x-m4v",webm:"video/webm",ogv:"video/ogg","3gp":"video/3gpp",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",avif:"image/avif",heic:"image/heic",heif:"image/heif"};
 if(["mov","mp4","m4v","webm","ogv","3gp"].includes(ext))return types[ext];
 if(supplied.startsWith("video/"))return supplied;
 if(types[ext])return types[ext];
 if(supplied.startsWith("image/"))return supplied;
 return supplied;
}
async function createDriveUploadSession(file,albumName,caption){
 const sha256=memoryFileMime(file).startsWith("image/")?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())),v=>v.toString(16).padStart(2,"0")).join(""):null;
 const response=await fetch("/api/memories/upload-sessions",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({fileName:file.name,mimeType:memoryFileMime(file),size:file.size,albumName,caption,sha256})});
 const result=await response.json().catch(()=>({}));
 if(result.code==="DUPLICATE_MEDIA")throw Object.assign(new Error(homeText("This photo already exists in this album.","ဤပုံသည် အယ်လ်ဘမ်ထဲတွင် ရှိပြီးသားဖြစ်၍ ထပ်မတင်နိုင်ပါ။")),{code:"DUPLICATE_MEDIA"});
 if(!response.ok)throw Object.assign(
  new Error(result.error||"Could not start Drive upload."),
  {code:result.code}
 );
 return result;
}
function putDriveUploadChunk(uploadUrl,file,start,chunkSize,onProgress){
 const end=Math.min(start+chunkSize,file.size);
 const chunk=file.slice(start,end);
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();
  xhr.open("PUT",uploadUrl,true);
  xhr.setRequestHeader("Content-Range","bytes "+start+"-"+(end-1)+"/"+file.size);
  xhr.upload.onprogress=event=>{if(event.lengthComputable)onProgress(start+event.loaded,file.size);};
  xhr.onload=()=>{
   if(xhr.status===200||xhr.status===201){
    let result={};try{result=JSON.parse(xhr.responseText||"{}");}catch(error){}
    if(result.id){resolve({complete:true,driveFileId:result.id});return;}
    reject(new Error("Google Drive completed the upload but did not return a file ID."));
    return;
   }
   if(xhr.status===308){resolve({complete:false});return;}
   reject(new Error(xhr.status?("Google Drive upload failed ("+xhr.status+")."):"Network or CORS error while uploading to Google Drive."));
  };
  xhr.onerror=()=>reject(new Error("Network or CORS error while uploading to Google Drive."));
  xhr.ontimeout=()=>reject(new Error("Google Drive upload timed out."));
  xhr.timeout=300000;
  xhr.send(chunk);
 });
}
async function getDriveUploadStatus(sessionId){
 const response=await fetch("/api/memories/upload-sessions/"+encodeURIComponent(sessionId)+"/status",{credentials:"same-origin"});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(
  new Error(result.error||"Could not check Drive upload status."),
  {code:result.code}
 );
 return result;
}
async function uploadDirectToDrive(file,uploadSession,onProgress){
 let offset=0,stalled=0;
 const chunkSize=8*1024*1024;
 while(offset<file.size){
  try{
   const sent=await putDriveUploadChunk(uploadSession.uploadUrl,file,offset,chunkSize,onProgress);
   if(sent.complete)return sent.driveFileId;
   const state=await getDriveUploadStatus(uploadSession.sessionId);
   if(state.complete&&state.driveFileId)return state.driveFileId;
   const next=Number(state.nextOffset||0);
   if(next>offset){offset=next;stalled=0;continue;}
   stalled++;
   if(stalled>=3)throw new Error("Direct Drive upload did not advance. Switching to the secure upload relay.");
  }catch(error){
   if(["drive_reconnect_required","drive_unavailable"].includes(error.code))throw error;
   let state;
   try{state=await getDriveUploadStatus(uploadSession.sessionId);}
   catch(statusError){
    throw Object.assign(
     new Error("Could not confirm the Drive upload position: "+(statusError.message||"status unavailable")),
     {code:statusError.code}
    );
   }
   if(state.complete&&state.driveFileId)return state.driveFileId;
   const next=Number(state.nextOffset||0);
   if(next>offset){offset=next;stalled=0;continue;}
   stalled++;
   if(stalled>=3)throw error;
  }
 }
 const finalState=await getDriveUploadStatus(uploadSession.sessionId);
 if(finalState.complete&&finalState.driveFileId)return finalState.driveFileId;
 throw new Error("Google Drive has not confirmed the completed upload.");
}
async function uploadThroughWorkerRelay(file,uploadSession,onProgress){
 let state=await getDriveUploadStatus(uploadSession.sessionId);
 if(state.complete&&state.driveFileId)return state.driveFileId;
 let offset=Number(state.nextOffset||0),stalled=0;
 const chunkSize=8*1024*1024;
 while(offset<file.size){
  const end=Math.min(offset+chunkSize,file.size);
  try{
   const chunk=file.slice(offset,end);
   const response=await fetch("/api/memories/upload-sessions/"+encodeURIComponent(uploadSession.sessionId)+"/chunk",{
    method:"POST",credentials:"same-origin",
    headers:{"Content-Type":"application/octet-stream","Content-Range":"bytes "+offset+"-"+(end-1)+"/"+file.size},
    body:chunk
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw Object.assign(
    new Error(result.error||"Upload relay failed."),
    {code:result.code}
   );
   if(result.complete&&result.driveFileId)return result.driveFileId;
   const next=Number(result.nextOffset||0);
   if(next>offset){offset=next;stalled=0;onProgress(offset,file.size);continue;}
  }catch(error){
   if(["drive_reconnect_required","drive_unavailable"].includes(error.code))throw error;
   state=await getDriveUploadStatus(uploadSession.sessionId);
   if(state.complete&&state.driveFileId)return state.driveFileId;
   const next=Number(state.nextOffset||0);
   if(next>offset){offset=next;stalled=0;onProgress(offset,file.size);continue;}
   stalled++;
   if(stalled>=3)throw error;
  }
  state=await getDriveUploadStatus(uploadSession.sessionId);
  if(state.complete&&state.driveFileId)return state.driveFileId;
  const next=Number(state.nextOffset||0);
  if(next>offset){offset=next;stalled=0;onProgress(offset,file.size);continue;}
  stalled++;
  if(stalled>=3)throw new Error("Upload relay could not advance. Check the connection and retry.");
 }
 state=await getDriveUploadStatus(uploadSession.sessionId);
 if(state.complete&&state.driveFileId)return state.driveFileId;
 throw new Error("Google Drive has not confirmed the completed upload.");
}
async function extractLegacyUploadCaptureMeta(file){
 try{
  if(!file||!memoryFileMime(file).startsWith("image/")||file.size>32*1024*1024)return null;
  const {extractPhotoExif}=await import("/assets/js/v8/photo-exif.mjs?v=jn-mem-009");
  const r=extractPhotoExif(new Uint8Array(await file.arrayBuffer()));
  if(!r?.hasExif||!r.metadata?.dirs)return null;
  const {dirs,littleEndian}=r.metadata;
  const ascii=(dir,tag)=>{
   const e=dirs[dir]?.find(x=>x.tag===tag);
   if(e?.type!==2||e.count!==e.raw.length||e.count>128||e.raw.at(-1)!==0)return null;
   let end=e.raw.length;while(end>0&&e.raw[end-1]===0)end--;
   const s=String.fromCharCode(...e.raw.subarray(0,end)).trim();
   return /^[\x20-\x7e]+$/.test(s)?s:null;
  };
  const out={};
  const stamp=ascii("exif",0x9003)||ascii("exif",0x9004)||ascii("ifd0",0x0132);
  const m=stamp?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if(m){
   const [,y,mo,d,h,mi,s]=m,iso=`${y}-${mo}-${d}T${h}:${mi}:${s}Z`,dt=new Date(iso);
   if(Number(y)>=1&&Number.isFinite(+dt)&&dt.toISOString().slice(0,19)===iso.slice(0,19)){
    out.photoDate=`${y}-${mo}-${d}`;out.photoTime=`${h}:${mi}:${s}`;
   }
  }
  const gps=dirs.gps||[];
  const get=tag=>gps.find(x=>x.tag===tag);
  const gstatus=get(9)?ascii("gps",9):null,gdatum=get(18)?ascii("gps",18):null;
  if((!gstatus||gstatus==="A")&&(!gdatum||["WGS-84","WGS 84","WGS84"].includes(gdatum))){
   const dms=(rt,vt,pos,neg,lim)=>{
    const ref=ascii("gps",rt),e=get(vt);
    if(![pos,neg].includes(ref)||e?.type!==5||e.count!==3||e.raw.length!==24)return null;
    const v=new DataView(e.raw.buffer,e.raw.byteOffset,e.raw.byteLength),a=[];
    for(let i=0;i<3;i++){const den=v.getUint32(i*8+4,littleEndian);if(!den)return null;a.push(v.getUint32(i*8,littleEndian)/den);}
    const val=a[0]+a[1]/60+a[2]/3600;
    if(a[0]>lim||a[1]>=60||a[2]>=60||val>lim)return null;
    return ref===neg?-val:val;
   };
   const lat=dms(1,2,"N","S",90),lon=dms(3,4,"E","W",180);
   if(Number.isFinite(lat)&&Number.isFinite(lon)){out.latitude=lat;out.longitude=lon;}
  }
  return Object.keys(out).length?out:null;
 }catch{return null;}
}
function appendCaptureMeta(form,meta){
 if(!meta)return;
 if(meta.photoDate)form.append("captureDate",meta.photoDate);
 if(meta.photoTime)form.append("captureTime",meta.photoTime);
 if(Number.isFinite(meta.latitude)&&Number.isFinite(meta.longitude)){
  form.append("captureLat",String(meta.latitude));
  form.append("captureLon",String(meta.longitude));
 }
}
async function finalizeDriveUpload(sessionId,driveFileId,thumbnail,viewerImage,story="",batchId=null,captureMeta=null){
 const form=new FormData();form.append("driveFileId",driveFileId);form.append("story",story);if(batchId)form.append("uploadBatchId",batchId);
 appendCaptureMeta(form,captureMeta);
 if(thumbnail)form.append("thumbnail",thumbnail,thumbnail.name||"thumbnail.jpg");
 if(viewerImage)form.append("viewerImage",viewerImage,viewerImage.name||"viewer.jpg");
 let response,result;
 for(let attempt=0;attempt<4;attempt++){
  try{response=await fetch("/api/memories/upload-sessions/"+encodeURIComponent(sessionId)+"/complete",{method:"POST",credentials:"same-origin",body:form});result=await response.json().catch(()=>({}));}
  catch(error){if(attempt===3)throw error;await new Promise(r=>setTimeout(r,1000*2**attempt));continue;}
  if(["drive_reconnect_required","drive_unavailable"].includes(result.code))break;
  if(response.ok||(!["UPLOAD_FINALIZING","CHECKSUM_PENDING"].includes(result.code)&&![429,502,503,504].includes(response.status))||attempt===3)break;
  await new Promise(r=>setTimeout(r,1000*2**attempt));
 }
 if(result.duplicate)throw Object.assign(new Error(homeText("This photo already exists in this album.","ဤပုံသည် အယ်လ်ဘမ်ထဲတွင် ရှိပြီးသားဖြစ်၍ ထပ်မတင်နိုင်ပါ။")),{code:"DUPLICATE_MEDIA"});
 if(!response.ok)throw Object.assign(
  new Error(result.error||"Drive upload could not be finalized."),
  {code:result.code}
 );
 return result;
}
async function uploadMemoryViaWorker(file,albumName,caption,thumbnail,viewerImage,story="",batchId=null,captureMeta=null){
 const form=new FormData();const mime=memoryFileMime(file);const normalizedFile=file.type===mime?file:new File([file],file.name,{type:mime,lastModified:file.lastModified});form.append("file",normalizedFile,file.name);form.append("albumName",albumName);form.append("caption",caption);form.append("story",story);if(batchId)form.append("uploadBatchId",batchId);
 appendCaptureMeta(form,captureMeta);
 if(thumbnail)form.append("thumbnail",thumbnail,thumbnail.name);
 if(viewerImage)form.append("viewerImage",viewerImage,viewerImage.name||"viewer.jpg");
 const response=await fetch("/api/memories/upload",{method:"POST",credentials:"same-origin",body:form});
 const result=await response.json().catch(()=>({}));
 if(result.duplicate)throw Object.assign(new Error(homeText("This photo already exists in this album.","ဤပုံသည် အယ်လ်ဘမ်ထဲတွင် ရှိပြီးသားဖြစ်၍ ထပ်မတင်နိုင်ပါ။")),{code:"DUPLICATE_MEDIA"});
 if(!response.ok)throw Object.assign(
  new Error(result.error||"Upload failed."),
  {code:result.code}
 );
 return result;
}

const memoryFileInput=document.getElementById("memoryFileInput");
let memoryDrafts=[];
let memoryPhotoSession=null;
for(const event of ["jn-session-change","jn-session-expired"])window.addEventListener(event,()=>{
 const who=hubIdentity();
 if(event==="jn-session-expired"||pausedUploadForOwnerReview?.who!==who)pausedUploadForOwnerReview=null;
 if(!(location.origin==="https://photo-v2.fixture.test"&&window.JN_PHOTO_V2_UI_FIXTURE===true)&&window.JNPhotoV2UI?.mode!=="production")return;
 if(event==="jn-session-expired"||memoryPhotoSession!==who){memoryPhotoSession=who;resetMemoryDrafts();}
});
function resetMemoryDrafts(){
 clearMemoryReviewJump();
 memoryDrafts=[];memoryFileInput.value="";renderMemoryDrafts();
}
function renderMemoryDrafts(){
 const preview=document.getElementById("memorySelectedPreview"),count=document.getElementById("memorySelectedCount");
 preview.replaceChildren();
 Object.assign(preview.style,{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(min(135px,100%),1fr))",gap:"12px",alignItems:"stretch",gridAutoRows:"1fr"});
 preview.classList.toggle("is-empty",memoryDrafts.length===0);
 const drop=memoryFileInput.closest(".memory-dropzone");drop.style.display="none";
 count.textContent=memoryDrafts.length+" "+homeText("selected","ရွေးထားသည်");
 const busy=()=>document.getElementById("uploadMemoryNow").disabled||window.JNPhotoV2UI?.memory.locked;
 memoryDrafts.forEach((draft,index)=>{
  const item=document.createElement("div");item.className="memory-selected-item";
  Object.assign(item.style,{minWidth:"0",padding:"8px",display:"grid",gap:"6px"});
  const frame=document.createElement("div");Object.assign(frame.style,{aspectRatio:"1",position:"relative",overflow:"hidden",borderRadius:"8px",display:"grid",placeItems:"center"});
  if(memoryFileMime(draft.file).startsWith("image/")){
   const img=document.createElement("img");img.alt=draft.file.name;img.loading="lazy";img.decoding="async";
   Object.assign(img.style,{width:"100%",height:"100%",objectFit:"cover",margin:"0"});
   const url=URL.createObjectURL(draft.file);img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;frame.append(img);
  }else{frame.textContent="▶";}
  if(draft.duplicateConfirmed){
   const badge=document.createElement("span");badge.className="memory-duplicate-badge";badge.textContent=homeText("Already saved","သိမ်းထားပြီးသား");badge.setAttribute("role","status");
   Object.assign(badge.style,{position:"absolute",left:"4px",bottom:"4px",maxWidth:"calc(100% - 8px)",padding:"4px 6px",borderRadius:"6px",background:"#854d0e",color:"#fff",fontSize:"11px",overflowWrap:"anywhere"});frame.append(badge);
  }
  const remove=document.createElement("button");remove.className="memory-draft-remove";remove.type="button";remove.textContent="×";remove.setAttribute("aria-label",homeText("Remove item","ပုံဖယ်ရန်"));
  Object.assign(remove.style,{position:"absolute",right:"4px",top:"4px",borderRadius:"50%",width:"30px",height:"30px",background:"#202b39",color:"white",border:"0"});
  remove.onclick=()=>{if(busy())return;memoryDrafts.splice(index,1);renderMemoryDrafts();};frame.append(remove);
  const info=document.createElement("button");info.className="memory-draft-info";info.type="button";info.textContent=(draft.caption||draft.story?"✓ ":"✎ ")+homeText("Photo info","ပုံအချက်အလက်");
  Object.assign(info.style,{fontSize:"12px",padding:"8px 2px",width:"100%"});
  info.onclick=()=>{if(busy())return;const dialog=document.createElement("dialog");dialog.className="registration-dialog memory-photo-info-dialog";Object.assign(dialog.style,{width:"min(92vw,420px)",padding:"24px"});
   const title=document.createElement("h3");title.textContent=homeText("Photo information","ပုံအချက်အလက်");
   const caption=document.createElement("textarea");caption.value=draft.caption;caption.maxLength=500;caption.rows=2;caption.placeholder=homeText("Caption / Title (optional)","ခေါင်းစဉ် (မထည့်လည်းရသည်)");
   const story=document.createElement("textarea");story.value=draft.story;story.maxLength=5000;story.rows=4;story.placeholder=homeText("Story (optional)","အမှတ်တရစာ (မထည့်လည်းရသည်)");
   for(const field of [caption,story]){field.setAttribute("aria-label",field.placeholder);Object.assign(field.style,{width:"100%",boxSizing:"border-box",marginBottom:"10px",font:"inherit"});}
   const save=document.createElement("button");save.className="memory-info-save";save.type="button";save.textContent=homeText("Save info","သိမ်းမည်");save.onclick=()=>{if(busy())return;draft.caption=caption.value;draft.story=story.value;dialog.close();renderMemoryDrafts();};
   const cancel=document.createElement("button");cancel.type="button";cancel.textContent=homeText("Cancel","ပယ်ဖျက်မည်");cancel.onclick=()=>dialog.close();
   dialog.addEventListener("keydown",e=>{if(e.key==="Escape")e.stopPropagation();});dialog.addEventListener("close",()=>dialog.remove());const actions=document.createElement("div");actions.className="memory-info-actions";actions.append(cancel,save);dialog.append(title,caption,story,actions);document.body.append(dialog);dialog.showModal();
  };
  const size=document.createElement("small");size.textContent=formatMemoryFileSize(draft.file.size);item.append(frame,size,info);preview.append(item);
 });
 const add=document.createElement("button");add.type="button";add.className="memory-draft-add";add.textContent="+ "+homeText(memoryDrafts.length?"Add more":"Choose photos or videos",memoryDrafts.length?"ထပ်ထည့်ရန်":"ပုံနှင့်ဗီဒီယို ရွေးရန်");
 Object.assign(add.style,{border:"2px dashed currentColor",borderRadius:"12px",background:"transparent",color:"inherit",padding:"12px",font:"inherit"});
 add.onclick=()=>{if(!busy())memoryFileInput.click();};preview.append(add);
}
memoryFileInput.addEventListener("change",()=>{
 if(document.getElementById("uploadMemoryNow").disabled||window.JNPhotoV2UI?.memory.locked){memoryFileInput.value="";return;}
 const files=[...(memoryFileInput.files||[])];
 const room=Math.max(0,100-memoryDrafts.length);
 memoryDrafts.push(...files.slice(0,room).map(file=>({file,caption:"",story:""})));
 memoryFileInput.value="";renderMemoryDrafts();
 document.getElementById("memoryUploadStatus").textContent=files.length>room?homeText("Maximum 100 files per upload.","တစ်ကြိမ်လျှင် ဖိုင် ၁၀၀ အထိသာ။"):"";
});
async function uploadAlbumMedia(editorStatus,lockedAlbumName){
  const files=memoryDrafts.map(d=>d.file);
  const status=editorStatus||document.getElementById("memoryUploadStatus");
  const button=document.getElementById("uploadMemoryNow");
  const albumSelect=document.getElementById("memoryAlbumSelect");
  clearMemoryReviewJump();
  const albumName=memoryComposerAlbum?.name||lockedAlbumName||(albumSelect.value==="__new__"?document.getElementById("newMemoryAlbumName").value.trim():albumSelect.value);
  if(!files.length){status.textContent=homeText("Please choose one or more photos or videos first.","ဓာတ်ပုံ သို့မဟုတ် ဗီဒီယို အရင်ရွေးပါ။");if(editorStatus)throw new Error(status.textContent);return;}
  if(!albumName){status.textContent=homeText("Please enter a name for your new album.","အယ်လ်ဘမ်အသစ် အမည်ထည့်ပါ။");if(editorStatus)throw new Error(status.textContent);return;}
  // Choose the transport before any V2 preparation/publication. Preserve
  // existing legacy video, HEIC, mixed batches, stories and new albums.
  // Once a V2 request is pinned, never fall back even if capability changes.
  const fixturePhoto=location.origin==="https://photo-v2.fixture.test"&&window.JN_PHOTO_V2_UI_FIXTURE===true;
  let runtime=window.JNPhotoV2UI,useV2=fixturePhoto;
  const matches=[...albumSelect.options].filter(o=>o.value===albumName&&o.value!=="__new__"&&o.dataset.albumId);
  const albumId=memoryComposerAlbum?.id||(matches.length===1?matches[0].dataset.albumId:null);
  if(location.origin==="https://joyfulnest.life"&&["owner","family_admin","parent","child"].includes(window.currentJoyfulnestUser?.role)){
    if(button.disabled)return;
    const selected=JSON.stringify(memoryDrafts.map(d=>[d.caption,d.story])),snapshot=[...files],selectedAlbum=albumSelect.value,selectedComposerId=memoryComposerAlbum?.id;
    const u=window.currentJoyfulnestUser,who=JSON.stringify([u.id,u.familyId||u.family_id,u.role]),priorDisabled=albumSelect.disabled;
    button.disabled=true;albumSelect.disabled=true;
    try{
      runtime=runtime?.mode==="production"?runtime:await ensureProductionPhotoUI();
      const cap=runtime&&!runtime.memory.locked?await runtime.capability(albumId,{refresh:true}):null;
      const next=window.currentJoyfulnestUser,now=next?JSON.stringify([next.id,next.familyId||next.family_id,next.role]):null;
      if(now!==who||selectedAlbum!==albumSelect.value||selectedComposerId!==memoryComposerAlbum?.id||snapshot.length!==memoryDrafts.length||snapshot.some((f,i)=>f!==memoryDrafts[i].file)||selected!==JSON.stringify(memoryDrafts.map(d=>[d.caption,d.story])))return;
      if(runtime)useV2=runtime.shouldUseMemory({locked:runtime.memory.locked,capability:cap,albumId,drafts:memoryDrafts});
    }finally{button.disabled=false;albumSelect.disabled=!!runtime?.memory?.locked||priorDisabled;}
  }
  if(useV2){
    if(!runtime?.enabled||!["owner","family_admin","parent","child"].includes(window.currentJoyfulnestUser?.role)){status.textContent=homeText("Photo upload is not ready.","ဓာတ်ပုံတင်ခြင်း အဆင်သင့် မဖြစ်သေးပါ။");if(editorStatus)throw Error(status.textContent);return;}
    if(button.disabled)return;
    const who=runtime.identity();memoryPhotoSession=who;
    const wasDisabled=albumSelect.disabled;
    button.disabled=true;albumSelect.disabled=true;status.classList.add("is-uploading");
    const meter=document.createElement("progress");meter.className="memory-transfer-progress";meter.max=files.length;meter.value=0;meter.setAttribute("aria-label",homeText("Photo preparation progress","ပုံပြင်ဆင်မှု တိုးတက်မှု"));status.parentElement.before(meter);
    const cancel=document.createElement("button");cancel.type="button";cancel.className="memory-composer-secondary-btn";cancel.textContent=homeText("Cancel preparation","ပြင်ဆင်မှု ပယ်ဖျက်ရန်");meter.after(cancel);cancel.onclick=()=>runtime.memory.cancel();
    try{
      await runtime.memory.upload({albumId,drafts:memoryDrafts,onProgress:p=>{if(who!==runtime.identity())return;cancel.disabled=p.phase!=="preparing";if(p.phase==="preparing"){meter.value=p.completed;status.textContent=homeText(`Preparing photos (${p.completed+1} / ${p.total})…`,`ဓာတ်ပုံများ ပြင်ဆင်နေပါသည် (${p.completed+1} / ${p.total})…`);}else{meter.removeAttribute("value");status.textContent=homeText("Saving memories…","အမှတ်တရများ သိမ်းနေပါသည်…");}}});
      if(who!==runtime.identity())return;
      pausedUploadForOwnerReview=null;
      clearMemoryReviewJump();
      status.textContent=homeText("Memories saved successfully.","အမှတ်တရများ သိမ်းပြီးပါပြီ။");
      resetMemoryDrafts();settingsNotice(status.textContent);
      if(runtime.mode==="production"){try{await Promise.all([loadApprovedMemories({fresh:true}),loadMemoryAlbums()]);}catch{}if(who!==runtime.identity())return;}
      if(!editorStatus){button.disabled=false;closeMemoryComposer();}
      if(window.JNMemoriesApp?.refresh){try{await window.JNMemoriesApp.refresh();}catch{}}
    }catch(error){
      if(who===runtime.identity()&&error.code==="duplicate-publication-archive"&&Array.isArray(error.duplicateIndices)&&error.duplicateIndices.length>0&&files.length===memoryDrafts.length&&files.every((file,i)=>file===memoryDrafts[i].file)&&error.duplicateIndices.every(i=>Number.isInteger(i)&&i>=0&&i<memoryDrafts.length)){
       const duplicates=new Set(error.duplicateIndices);memoryDrafts.forEach((draft,i)=>{draft.duplicateConfirmed=duplicates.has(i);});renderMemoryDrafts();
      }
      if(who===runtime.identity()){
       const isPendingReview=error.code==="photo-owner-review-pending"||(error.code==="photo-owner-review-unavailable"&&!!error.ownerReviewRequestId);
       const message=error.code==="duplicate-publication-archive"&&Array.isArray(error.duplicateIndices)?homeText("Already saved in your family: photo(s) ","မိသားစုထဲတွင် သိမ်းထားပြီးသော ပုံနံပါတ်များ - ")+error.duplicateIndices.map(i=>i+1).join(", ")+(error.draftUnlockAllowed===true&&!runtime.memory.locked?homeText(". Remove the marked photos and retry.","။ အမှတ်အသားပြထားသော ပုံများကို ဖယ်ပြီး ပြန်တင်နိုင်ပါသည်။"):homeText(". Upload recovery is still pending.","။ တင်ခြင်း ပြန်လည်စစ်ဆေးရန် ကျန်ရှိပါသည်။")):runtime.error(
        isPendingReview?"photo-owner-review-pending":error,
        homeText
       );
       if(isPendingReview){
        setMemoryPendingReviewUI(status,message,{allowJump:true,editorStatus});
       }else{
        clearMemoryReviewJump();
        status.textContent=message;
       }
       if(editorStatus)throw Error(status.textContent);
      }
    }finally{button.disabled=false;albumSelect.disabled=!!runtime.memory.locked||(memoryComposerAlbum?wasDisabled:false);meter.remove();cancel.remove();status.classList.remove("is-uploading");}
    return;
  }
  if(files.length>100){status.textContent=homeText("Please upload up to 100 files at a time.","တစ်ကြိမ်လျှင် ဖိုင် ၁၀၀ အထိသာ တင်ပါ။");if(editorStatus)throw new Error(status.textContent);return;}
  const invalid=files.find(file=>{
    const mime=memoryFileMime(file),video=mime.startsWith("video/"),image=mime.startsWith("image/");
    return (!video&&!image)||(video&&file.size>1024*1024*1024)||(image&&file.size>25*1024*1024)||!file.size;
  });
  if(invalid){status.textContent=invalid.name+" is not supported or exceeds the limit (photos 25 MB, videos 1 GB).";if(editorStatus)throw new Error(status.textContent);return;}
  button.disabled=true;
  const meter=document.createElement("progress");meter.className="memory-transfer-progress";meter.max=100;meter.value=0;meter.setAttribute("aria-label","Upload transfer progress");status.parentElement.before(meter);Object.assign(meter.style,{display:"block",width:"100%",maxWidth:"100%"});status.classList.add("is-uploading");
  const batchId=crypto.randomUUID();
  let uploaded=0,failed=0,completed=0,pendingReviewCount=0,driveBlocked=false;
  const errors=[],progress=files.map(()=>0);
  const transferSizes=files.map(file=>file.size);
  let totalBytes=transferSizes.reduce((sum,size)=>sum+size,0);
  const captions=memoryDrafts.map(d=>d.caption.trim());
  const stories=memoryDrafts.map(d=>d.story.trim());
  const updateProgress=(index,loaded)=>{
    progress[index]=Math.min(transferSizes[index],Math.max(progress[index],loaded));
    const sent=progress.reduce((sum,value)=>sum+value,0);if(sent>=totalBytes&&completed<files.length)meter.removeAttribute("value");else meter.value=Math.min(99,Math.round(sent/Math.max(1,totalBytes)*100));
    status.textContent=homeText("Uploading memories…","အမှတ်တရများ တင်နေပါသည်…");
  };
  const uploadOne=async(file,index)=>{
    try{
      const captureMeta=memoryFileMime(file).startsWith("image/")?await extractLegacyUploadCaptureMeta(file):null;
      if(memoryFileMime(file).startsWith("image/") &&
         window.JN_V8_MEMORY_COMPRESSION_READY === true){
        status.textContent=homeText(
          "Optimizing photo…",
          "ဓာတ်ပုံ အရွယ်အစား လျှော့ချနေပါသည်…"
        );

        if(typeof window.JN726Compress!=="function")
          throw new Error("Photo optimization unavailable.");

        const original=file;
        const optimized=await window.JN726Compress(original,"memory");

        if(optimized.type!=="image/webp"||
           optimized.size<=0||optimized.size>800000)
          throw new Error("Photo optimization validation failed.");

        file=new File(
          [optimized],
          original.name.replace(/\.[^.]+$/,"")+".webp",
          {
            type:"image/webp",
            lastModified:original.lastModified
          }
        );
        transferSizes[index]=file.size;
        totalBytes=transferSizes.reduce((sum,size)=>sum+size,0);
      }

      // Generate a lightweight poster for large videos too; the original video remains unchanged.
      const thumbnailPromise=createMemoryThumbnail(file).catch(()=>null);
      const viewerPromise=createMemoryViewerImage(file).catch(()=>null);
      let uploadSession;
      try{
        uploadSession=await createDriveUploadSession(file,albumName,captions[index]);
      }catch(startError){
        if([
          "DUPLICATE_MEDIA",
          "drive_reconnect_required",
          "drive_unavailable"
        ].includes(startError.code))throw startError;
        if(file.size>16*1024*1024)throw new Error(startError.message||"Could not start a large-file Drive upload.");
        const thumbnail=await thumbnailPromise;
        const viewerImage=await viewerPromise;
        const workerRes=await uploadMemoryViaWorker(file,albumName,captions[index],thumbnail,viewerImage,stories[index],batchId,captureMeta);
        if(workerRes?.visibleInGallery===false||["manual_review","pending_review"].includes(workerRes?.moderationStatus))pendingReviewCount++;
        progress[index]=file.size;
        uploaded++;
        return;
      }
      let driveFileId;
      try{
        driveFileId=await uploadDirectToDrive(file,uploadSession,(loaded)=>updateProgress(index,loaded));
      }catch(directError){
        if(["drive_reconnect_required","drive_unavailable"].includes(directError.code))throw directError;
        // Safari/iOS may block cross-origin requests to Drive; relay 8 MB chunks through the same-origin Worker.
        status.textContent=homeText("Uploading memories…","အမှတ်တရများ တင်နေပါသည်…");
        driveFileId=await uploadThroughWorkerRelay(file,uploadSession,(loaded)=>updateProgress(index,loaded));
      }
      const thumbnail=await thumbnailPromise;
      const viewerImage=await viewerPromise;
      const finalizeRes=await finalizeDriveUpload(uploadSession.sessionId,driveFileId,thumbnail,viewerImage,stories[index],batchId,captureMeta);
      if(finalizeRes?.visibleInGallery===false||["manual_review","pending_review"].includes(finalizeRes?.moderationStatus))pendingReviewCount++;
      progress[index]=file.size;
      uploaded++;
    }catch(error){
      failed++;
      if(error.code==="drive_reconnect_required"){
        driveBlocked=true;
        errors.push(file.name+": "+homeText(
          "Google Drive authorization expired. Ask your family owner to reconnect Drive in Settings.",
          "Google Drive ချိတ်ဆက်ခွင့် ပြန်လည်ရယူရန် Settings တွင် မိသားစုပိုင်ရှင်က ပြန်ချိတ်ပေးပါ။"
        ));
      }else if(error.code==="drive_unavailable"){
        driveBlocked=true;
        errors.push(file.name+": "+homeText(
          "Google Drive is temporarily unavailable. Please try again later.",
          "Google Drive ယာယီအသုံးမပြုနိုင်ပါ။ နောက်မှ ပြန်စမ်းပါ။"
        ));
      }else{
        errors.push(file.name+": "+(error.message||"Upload failed"));
      }
    }finally{
      completed++;
      updateProgress(index,progress[index]);
      status.textContent=homeText("Uploading memories…","အမှတ်တရများ တင်နေပါသည်…");
    }
  };
  try{
    // Validate the album's Drive through the first successful upload.
    // Duplicate or file-specific failures do not authorize parallel uploads.
    let start=0;

    while(start<files.length&&!driveBlocked&&uploaded===0){
      await uploadOne(files[start],start);
      start++;
    }

    // Continue with bounded parallel uploads only after a successful save.
    for(;start<files.length&&!driveBlocked;start+=2){
      await Promise.all(
        files.slice(start,start+2)
          .map((file,offset)=>uploadOne(file,start+offset))
      );
    }

    if(driveBlocked&&start<files.length){
      const skipped=files.length-start;
      failed+=skipped;
      errors.push(homeText(
        skipped+" remaining files were not attempted because Drive authorization is unavailable.",
        "Google Drive ချိတ်ဆက်မှု အဆင်မပြေသဖြင့် ကျန်ဖိုင် "+skipped+" ခုကို ဆက်မတင်ပါ။"
      ));
    }
    // Release only the saved batch. A failed request leaves the durable fallback queued.
    try{await fetch("/api/memories/upload-batch/complete",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({batchId}),keepalive:true});}catch{}
    meter.removeAttribute("value");
    if(errors.length)console.warn("Memory upload issues",errors);
    status.textContent=failed?homeText("Some memories could not be saved. Check your album before trying again.","အချို့အမှတ်တရများ မသိမ်းနိုင်ပါ။ ထပ်မတင်မီ အယ်လ်ဘမ်ကို စစ်ဆေးပါ။"):homeText("Memories saved successfully.","အမှတ်တရများ သိမ်းပြီးပါပြီ။");
    if(errors.length){const info=document.createElement("dialog");info.className="album-cover-picker";const title=document.createElement("h3");title.textContent=homeText("Upload information","ပုံတင်ခြင်း အချက်အလက်");const list=document.createElement("div");list.style.cssText="max-height:45dvh;overflow:auto;overflow-wrap:anywhere";for(const error of errors){const p=document.createElement("p");p.textContent=error;list.append(p);}const close=document.createElement("button");close.type="button";close.textContent=homeText("Close","ပိတ်မည်");close.onclick=()=>info.close();info.onclose=()=>info.remove();info.append(title,list,close);document.body.append(info);info.showModal();}
    if(uploaded){
      await Promise.all([loadApprovedMemories(),loadMemoryAlbums()]);
      const uploadedAlbum=(document.getElementById("approvedMemoryGallery")._memoryAlbums||[]).find(album=>album.name===albumName);
      if(albumSelect.value==="__new__")albumSelect.value=albumName;
      document.getElementById("newMemoryAlbumName").hidden=true;
      if(window.JNMemoriesApp?.refresh){
        try{await window.JNMemoriesApp.refresh({albumId:uploadedAlbum?.id||memoryComposerAlbum?.id||null});}catch{}
      }else if(uploadedAlbum&&activeMemoryAlbumId===uploadedAlbum.id){
        openUploadedMemoryAlbum(uploadedAlbum.id);
      }
    }
    if(!failed)meter.value=100;
    if(uploaded>0&&failed===0&&pendingReviewCount>0){
      resetMemoryDrafts();
      const reviewMsg=homeText(
        "Uploaded photos are awaiting Owner Review before appearing in the album.",
        "တင်ထားသော ဓာတ်ပုံများသည် အယ်လ်ဘမ်တွင် မပေါ်မီ မိသားစုပိုင်ရှင်၏ စစ်ဆေးမှုကို စောင့်ဆိုင်းနေပါသည်။"
      );
      setMemoryPendingReviewUI(status,reviewMsg,{allowJump:true,editorStatus});
      settingsNotice(reviewMsg);
    }else if(uploaded>0&&failed===0){
      pausedUploadForOwnerReview=null;
      settingsNotice(homeText("Memories saved successfully.","အမှတ်တရများ သိမ်းပြီးပါပြီ။"));
      resetMemoryDrafts();
      if(!editorStatus){button.disabled=false;closeMemoryComposer();}
    }
    if(editorStatus&&failed)throw new Error(status.textContent);
  }finally{button.disabled=false;meter.remove();status.classList.remove("is-uploading");}
}
document.getElementById("uploadMemoryNow").addEventListener("click",()=>uploadAlbumMedia());

/* Google Drive connection UI preview — OAuth is intentionally not enabled yet. */
const driveOverlay=document.getElementById("driveConnectOverlay");
document.getElementById("openDriveSettings").addEventListener("click",()=>{
  if(window.currentJoyfulnestUser?.role==="owner"){openFamilySettings("general");requestAnimationFrame(()=>document.getElementById("familyStorageCard")?.scrollIntoView({block:"start",behavior:"smooth"}));return;}
  driveOverlay.hidden=false;
  refreshDriveConnectionStatus();
  document.getElementById("closeDriveSettings").focus({preventScroll:true});
});
document.getElementById("closeDriveSettings").addEventListener("click",()=>{driveOverlay.hidden=true;});
driveOverlay.addEventListener("click",event=>{if(event.target===driveOverlay)driveOverlay.hidden=true;});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!driveOverlay.hidden)driveOverlay.hidden=true;});
document.getElementById("connectGoogleDrivePreview").addEventListener("click",async()=>{
  const button=document.getElementById("connectGoogleDrivePreview");
  const message=document.getElementById("drivePreviewMessage");
  button.disabled=true;
  message.textContent=language==="my"?"Google Drive ချိတ်ဆက်ရန် ပြင်ဆင်နေပါသည်...":"Preparing Google Drive connection...";
  try{
    const result=await window.JoyfulnestAPI.getDriveAuthorization();
    if(!result.authorizationUrl)throw new Error(result.error||"Drive connection is not configured.");
    window.location.href=result.authorizationUrl;
  }catch(error){
    message.textContent=error.message||"Unable to start Google Drive connection.";
    button.disabled=false;
  }
});
function renderDriveConnectionStatus(result){
  const button=document.getElementById("openDriveSettings");
  const state=result.status||
    (result.connected?"connected":"disconnected");

  const labels={
    connected:homeText("Storage · Connected","Storage · ချိတ်ဆက်ပြီး"),
    disconnected:homeText("Storage · Connect","Storage · မချိတ်ရသေး"),
    reconnect_required:homeText("Storage · Reconnect","Storage · ပြန်ချိတ်ရန်"),
    unavailable:homeText("Storage · Unavailable","Storage · ယာယီအသုံးမပြုနိုင်")
  };

  const label=labels[state]||labels.unavailable;

  if(button){
    button.classList.toggle("is-connected",state==="connected");
    button.classList.toggle("is-disconnected",state!=="connected");
    button.setAttribute("aria-label",label);
    button.querySelector(".drive-status-label")?.replaceChildren(
      document.createTextNode(label)
    );
  }

  const message=document.getElementById("drivePreviewMessage");
  if(message){
    message.textContent=state==="connected"
      ?homeText("Connected Google Account: ","ချိတ်ဆက်ထားသော Google Account: ")+(result.accountEmail||"Google Drive")
      :state==="reconnect_required"
      ?homeText("Ask your family owner to reconnect Google Drive in Settings.","Settings တွင် Google Drive ပြန်ချိတ်ရန် မိသားစုပိုင်ရှင်ကို အသိပေးပါ။")
      :label;
  }
}

async function refreshDriveConnectionStatus(){
  try{
    renderDriveConnectionStatus(
      await window.JoyfulnestAPI.getDriveStatus()
    );
  }catch(error){
    renderDriveConnectionStatus({status:"unavailable"});
  }
}
const driveQuery=new URLSearchParams(location.search).get("drive");
window.joyfulnestDriveCallback=driveQuery;
if(driveQuery){
  history.replaceState({},document.title,location.pathname+location.hash);
  if(driveQuery==="connected")setTimeout(()=>refreshDriveConnectionStatus(),500);
}


document.querySelectorAll("[data-open-family-finance]").forEach(card=>{
  card.addEventListener("click",showFamilyFinance);
  card.addEventListener("keydown",event=>{if(card.tagName!=="BUTTON"&&(event.key==="Enter"||event.key===" ")){event.preventDefault();showFamilyFinance();}});
});
document.getElementById("backFromFamilyFinance").addEventListener("click",()=>{
  if(window.currentJoyfulnestUser)showDashboard(window.currentJoyfulnestUser);
});

document.querySelectorAll("[data-open-family-hub]").forEach(card=>{
  card.addEventListener("click",showFamilyHub);
  card.addEventListener("keydown",event=>{if(card.tagName!=="BUTTON"&&(event.key==="Enter"||event.key===" ")){event.preventDefault();showFamilyHub();}});
});
let savedFamilyName="";
let familyNameSaving=false;
function settingsNotice(message,type="success"){let box=document.getElementById("settingsToast");if(!box){box=document.createElement("div");box.id="settingsToast";box.setAttribute("role","status");box.setAttribute("aria-live","polite");document.body.append(box)}box.textContent=message;box.dataset.type=type;box.hidden=false;clearTimeout(box.hideTimer);box.hideTimer=setTimeout(()=>box.hidden=true,type==="error"?6500:3600)}
window.JoyfulnestSettingsNotice=settingsNotice;
function settingsDirty(){if(window.currentJoyfulnestUser?.role==="guest")return false;return (!document.getElementById("familyNameSettings").hidden&&document.getElementById("familyNameInput").value.trim()!==savedFamilyName)||!!window.JoyfulnestSpace?.hasChanges?.()||!!document.getElementById("jnInvitationPanel")?.hasChanges?.()}
function settingsCanLeave(){if(familyNameSaving||window.JoyfulnestSpace?.isSaving?.()||document.getElementById("jnInvitationPanel")?.isSaving?.()){settingsNotice(language==="my"?"သိမ်းဆည်းနေပါသည်။ ခဏစောင့်ပါ။":"Please wait for saving to finish.","busy");return false}return !settingsDirty()||confirm(language==="my"?"မသိမ်းရသေးသော ပြောင်းလဲမှုများကို စွန့်လွှတ်မည်လား။":"Discard unsaved changes?")}
window.JoyfulnestSettingsCanLeave=settingsCanLeave;window.JoyfulnestSettingsHasChanges=settingsDirty;
window.addEventListener("beforeunload",e=>{if(!document.getElementById("familySettingsPage").hidden&&(settingsDirty()||familyNameSaving||window.JoyfulnestSpace?.isSaving?.()||document.getElementById("jnInvitationPanel")?.isSaving?.())){e.preventDefault();e.returnValue=""}});
function updateFamilySaveState(){
  const input=document.getElementById("familyNameInput");
  const button=document.getElementById("saveFamilySettings");
  const changed=input.value.trim()!==savedFamilyName;
  button.disabled=familyNameSaving||!changed||input.value.trim().length<2||input.value.trim().length>80;
  button.classList.toggle("is-dirty",changed);
}
let primarySettingsLookup=false;
async function openPrimaryFamilySettings(tab,restore,user){
 if(primarySettingsLookup)return;
 primarySettingsLookup=true;
 try{
  const response=await fetch("/api/auth/families",{credentials:"same-origin",cache:"no-store"});
  if(!response.ok)throw new Error("Family lookup failed");
  const data=await response.json();
  if(window.currentJoyfulnestUser?.id!==user.id||window.currentJoyfulnestUser?.familyId!==user.familyId)return;
  const primary=data.families.find(f=>f.role!=="guest");
  if(primary){
   const switched=await fetch("/api/auth/families",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({familyId:primary.id})});
   if(!switched.ok)throw new Error("Family switch failed");
   location.replace("/#family/settings/general");location.reload();return;
  }
  openFamilySettings(tab,restore,true);
 }catch{settingsNotice(language==="my"?"မူလမိသားစု ဆက်တင် ရယူ၍မရပါ။ ပြန်စမ်းပါ။":"Could not open your family settings. Please retry.","error");}
 finally{primarySettingsLookup=false;}
}
function openFamilySettings(tab="general",restore=false,accountOnly=false){
  const user=window.currentJoyfulnestUser;if(!user)return false;
  const guest=user.role==="guest";if(guest&&!accountOnly){void openPrimaryFamilySettings(tab,restore,user);return true;}tab=window.JoyfulnestRegistration?.normalizeSettingsTab(tab,user.role)||(guest?"personal":"general");
  window.JoyfulnestRooms.hide();document.getElementById("familyIdentityActions").open=false;
  for(const id of ["publicContent","loginPage","familyHubPage","memoriesPage","familyFinancePage"])document.getElementById(id).hidden=true;
  document.getElementById("dashboard").hidden=false;
  document.getElementById("dashboard").querySelectorAll(".dashboard-heading,.dashboard-family,.dashboard-section-heading,.dashboard-grid,.dashboard-note,.family-home-content").forEach(el=>el.hidden=true);
  const page=document.getElementById("familySettingsPage"),wasOpen=!page.hidden;page.dataset.settingsScope=accountOnly?"account":"family";document.getElementById("primaryFamilySetupButton").hidden=!accountOnly;document.getElementById("spaceMemberSettings").hidden=accountOnly;if(accountOnly)document.getElementById("personalProfilePreview").textContent=(user.displayName||"J").trim().charAt(0);delete page.dataset.settingsRole;page.hidden=false;
  document.getElementById("personalSettingsName").textContent=user.displayName||"";syncPersonalPreferences();refreshPersonalGoogleStatus(user);
  if(!restore&&location.hash!=="#family/settings/"+tab){if(wasOpen)history.replaceState(history.state,"","#family/settings/"+tab);else history.pushState({jnSettings:true},"","#family/settings/"+tab);}
  window.JoyfulnestRegistration?.selectSettingsTab(tab);
  if(guest){window.JoyfulnestGuestDestination="settings";window.dispatchEvent(new Event("jn-guest-navigation"));page.scrollTop=0;window.scrollTo({top:0,behavior:"instant"});return true;}
  refreshFamilyStorage(user);
  if(wasOpen){page.scrollTop=0;return true;}
  window.JoyfulnestSpace?.load();
  const adminCard=document.getElementById("globalAdminAppearanceCard");
  if(adminCard){adminCard.hidden=true;fetch("/api/admin/appearance",{cache:"no-store",credentials:"same-origin"}).then(async r=>{if(r.ok&&!page.hidden&&window.currentJoyfulnestUser?.id===user.id){const data=await r.json();adminCard.hidden=data.canPublish!==true;}}).catch(()=>{});}
  const input=document.getElementById("familyNameInput");input.value=user.familyName||"";savedFamilyName=input.value.trim();
  const message=document.getElementById("familySettingsMessage");message.textContent="";message.className="family-settings-message";updateFamilySaveState();
  page.scrollTop=0;window.scrollTo({top:0,behavior:"instant"});return true;
}
window.openFamilySettings=openFamilySettings;
document.getElementById("primaryFamilySetupButton").onclick=()=>window.JoyfulnestOpenPrimaryFamilySetup?.();
window.JoyfulnestGuestSettingsExit=()=>{if(window.currentJoyfulnestUser?.role==="guest"&&!document.getElementById("familySettingsPage").hidden){window.JoyfulnestGuestDestination="home";showDashboard(window.currentJoyfulnestUser);}};
let personalGoogleStatusRequest=0;
let personalGoogleState="loading";
function renderPersonalGoogleStatus(){
 const status=document.getElementById("personalGoogleStatus"),link=document.getElementById("personalGoogleLink");
 link.hidden=personalGoogleState!=="unlinked";
 link.style.display=link.hidden?"none":"";
 const labels={loading:["Checking Google account…","Google အကောင့် စစ်ဆေးနေပါသည်…"],linked:["Google account connected","Google အကောင့် ချိတ်ဆက်ထားပြီးပါပြီ"],unlinked:["Google account not connected","Google အကောင့် မချိတ်ဆက်ရသေးပါ"],error:["Google account status unavailable. Reopen Settings to retry.","Google အကောင့် အခြေအနေ စစ်ဆေးမရပါ။ ဆက်တင်ကို ပြန်ဖွင့်ပါ။"]};
 status.textContent=labels[personalGoogleState][language==="my"?1:0];
}
async function refreshPersonalGoogleStatus(user){
 const token=++personalGoogleStatusRequest;personalGoogleState="loading";renderPersonalGoogleStatus();
 try{
  const response=await fetch("/api/auth/google/status",{cache:"no-store",credentials:"same-origin"});
  if(!response.ok)throw new Error("Google status unavailable");
  const data=await response.json();if(typeof data.linked!=="boolean")throw new Error("Invalid Google status");
  if(token!==personalGoogleStatusRequest||window.currentJoyfulnestUser?.id!==user.id)return;
  personalGoogleState=data.linked?"linked":"unlinked";
 }catch{if(token!==personalGoogleStatusRequest||window.currentJoyfulnestUser?.id!==user.id)return;personalGoogleState="error";}
 renderPersonalGoogleStatus();
}
function syncPersonalPreferences(){renderPersonalGoogleStatus();document.getElementById("personalLanguage").value=language;document.getElementById("personalTheme").value=theme;}
document.getElementById("personalLanguage").addEventListener("change",e=>applyLanguage(e.target.value));
document.getElementById("personalTheme").addEventListener("change",e=>applyTheme(e.target.value));
document.getElementById("openMyProfile").addEventListener("click",()=>openFamilySettings("general"));
document.getElementById("openFamilySettings").addEventListener("click",()=>openFamilySettings("general"));
document.getElementById("backFromFamilySettings").addEventListener("click",()=>{if(window.currentJoyfulnestUser){if(window.currentJoyfulnestUser.role==="guest"){window.JoyfulnestGuestSettingsExit();return;}if(!settingsCanLeave())return;window.JoyfulnestSpace?.discardChanges?.();for(const id of ["spacePhotoDialog","profilePhotoViewer"])if(document.getElementById(id)?.open)document.getElementById(id).close();if(history.state?.jnSettings){window.JoyfulnestSettingsLeaving=true;history.back();return;}history.replaceState(null,"","#family/home");showDashboard(window.currentJoyfulnestUser,true);window.scrollTo({top:0,behavior:"instant"});}});
const familyDock=document.getElementById("familyFloatingNav");
if(familyDock){
 document.body.append(familyDock);const home=document.getElementById("floatingSettingsHome"),parent=document.getElementById("floatingFamilyRoot"),detail=document.getElementById("memoryAlbumDetailInline");
 const pages=[["familySettingsPage","backFromFamilySettings"],["memoriesPage","backFromMemories"],["familyHubPage","backToDashboard"],["familyFinancePage","backFromFamilyFinance"],["familyRoomPage","backFromFamilyRoom"]];
 const visible=()=>pages.find(([id])=>{const page=document.getElementById(id);return page&&!page.hidden&&(id!=="familySettingsPage"||!document.getElementById("dashboard").hidden)});
 const sync=()=>{const current=visible();familyDock.hidden=!window.currentJoyfulnestUser||!current;parent.hidden=!(current?.[0]==="memoriesPage"&&!detail.hidden);document.getElementById("floatingFamilyRootLabel").textContent=document.documentElement.lang==="my"?"အယ်လ်ဘမ်များ":"Albums";parent.setAttribute("aria-label",document.documentElement.lang==="my"?"အယ်လ်ဘမ်များသို့ ပြန်ရန်":"Return to all albums");};
 home.addEventListener("click",()=>{const current=visible();if(current)document.getElementById(current[1]).click()});
 parent.addEventListener("click",()=>{if(!detail.hidden){document.getElementById("memoryAlbumDetailInlineBack").click();const page=document.getElementById("memoriesPage");page.scrollTop=0;window.scrollTo({top:0,behavior:"instant"})}});
 const observer=new MutationObserver(sync);for(const id of [...pages.map(x=>x[0]),"dashboard","memoryAlbumDetailInline"])observer.observe(document.getElementById(id),{attributes:true,attributeFilter:["hidden"]});observer.observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});sync();
}

// Full mobile navigation, using the same authorized routes as desktop.
(function(){
 const dock=document.getElementById("familyMobileNav");if(!dock)return;document.body.append(dock);
 const mq=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)");
 const pages={home:"dashboard",memories:"memoriesPage",family:"familyHubPage",finance:"familyFinancePage",settings:"familySettingsPage"};
 const labels={home:["Home","မူလ"],memories:["Memories","အမှတ်တရ"],family:["Family","မိသားစု"],finance:["Finance","ဘဏ္ဍာရေး"],settings:["Settings","ဆက်တင်"]};
 const visible=id=>{const el=document.getElementById(id);return !!el&&!el.hidden};
 const current=()=>window.currentJoyfulnestUser?.role==="guest"?(window.JoyfulnestGuestDestination||"home"):visible("dashboard")&&visible("familySettingsPage")?"settings":visible("memoriesPage")?"memories":visible("familyHubPage")?"family":visible("familyFinancePage")?"finance":"home";
 const sync=()=>{const u=window.currentJoyfulnestUser;const active=mq.matches&&!!u&&!visible("loginPage")&&!visible("publicContent")&&Object.values(pages).concat("familyRoomPage").some(visible);dock.hidden=!active;document.body.classList.toggle("jn-mobile-dock-active",active);for(const b of dock.querySelectorAll("button")){const k=b.dataset.destination;b.hidden=u?.role==="guest"?k==="finance":k==="finance"&&!homeCanFinance(u);const on=k===current();b.classList.toggle("is-active",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");b.querySelector("span").textContent=labels[k][document.documentElement.lang==="my"?1:0];}};
 dock.addEventListener("click",e=>{const b=e.target.closest("button[data-destination]");if(!b||b.hidden)return;if(b.dataset.destination==="memories"&&current()==="memories"&&visible("memoryAlbumDetailInline")){document.getElementById("memoryAlbumDetailInlineBack").click();return;}if(b.dataset.destination===current()&&!visible("familyRoomPage")&&window.currentJoyfulnestUser?.role!=="guest")return;const u=window.currentJoyfulnestUser;if(!u)return;const dest=b.dataset.destination;if(u.role==="guest"){window.JoyfulnestGuestNavigate?.(dest);return;}if(current()==="settings"){if(!settingsCanLeave())return;window.JoyfulnestSpace?.discardChanges?.();for(const id of ["spacePhotoDialog","profilePhotoViewer"])if(document.getElementById(id)?.open)document.getElementById(id).close();document.getElementById("familySettingsPage").hidden=true;}if(dest==="home")showDashboard(u);else if(dest==="memories")showMemories();else if(dest==="family")showFamilyHub();else if(dest==="finance")showFamilyFinance();else if(dest==="settings")openFamilySettings("general");sync();});
 const observer=new MutationObserver(sync);for(const id of [...Object.values(pages),"familyRoomPage","loginPage","publicContent"]) {const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:["hidden"]});}observer.observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});mq.addEventListener("change",sync);window.addEventListener("jn-guest-navigation",sync);sync();
})();

document.getElementById("familyNameInput").addEventListener("input",()=>{
  document.getElementById("familySettingsMessage").textContent="";
  document.getElementById("familySettingsMessage").className="family-settings-message";
  updateFamilySaveState();
});
document.getElementById("saveFamilySettings").addEventListener("click",async()=>{
  const input=document.getElementById("familyNameInput"),message=document.getElementById("familySettingsMessage"),button=document.getElementById("saveFamilySettings"),familyName=input.value.trim();
  if(familyName.length<2||familyName.length>80){message.textContent=language==="my"?"Family Name ကို ၂ လုံးမှ ၈၀ လုံးအတွင်း ထည့်ပါ။":"Enter a family name between 2 and 80 characters.";message.className="family-settings-message is-error";return;}
  if(familyName===savedFamilyName){updateFamilySaveState();return;}
  familyNameSaving=true;input.disabled=true;button.disabled=true;message.textContent=language==="my"?"သိမ်းဆည်းနေပါသည်...":"Saving...";
  message.className="family-settings-message is-saving";
  try{
    const response=await fetch("/api/family/profile",{method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({familyName})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||"Save failed");
    savedFamilyName=result.familyName;
    window.currentJoyfulnestUser.familyName=result.familyName;
    document.getElementById("familyName").textContent=result.familyName;
    document.getElementById("hubFamilyName").textContent=result.familyName;
    message.textContent=language==="my"?"✓ Family Name ပြောင်းလဲမှုကို အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ။":"✓ Family name changes saved successfully.";
    message.className="family-settings-message is-success";settingsNotice(message.textContent);
  }catch(error){
    message.textContent=language==="my"?"သိမ်းဆည်း၍မရပါ။ အင်တာနက်နှင့် ခွင့်ပြုချက်ကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။":"Could not save your changes. Check your connection and permissions, then try again.";
    message.className="family-settings-message is-error";settingsNotice(message.textContent,"error");
  }finally{familyNameSaving=false;input.disabled=false;updateFamilySaveState()}
});
document.getElementById("openPostComposer").addEventListener("click",()=>{
  if(hubPostSubmitting)return;
  const editor=document.getElementById("hubComposeEditor");
  editor.hidden=!editor.hidden;
  if(!editor.hidden){void ensureProductionPhotoUI().then(()=>{if(!editor.hidden){window.JNHubPhotos?.refresh();window.JNComposerMedia?.refresh();}});document.getElementById("hubPostDraft").focus();}
});
document.getElementById("cancelPostComposer").addEventListener("click",()=>{
  if(hubPostSubmitting)return;
  if(window.JNHubPhotos?.reset()===false)return;
  window.JNComposerMedia?.clear();
  document.getElementById("hubComposeEditor").hidden=true;
  document.getElementById("hubPostDraft").value="";
  if(typeof updateHubPostButton==="function")updateHubPostButton();
  if(typeof hubPostStatus!=="undefined"&&hubPostStatus)hubPostStatus.textContent="";
});
const hubPostDraft=document.getElementById("hubPostDraft");
const hubPostButton=document.querySelector(".hub-submit-post");
const hubPostStatus=document.getElementById("hubPostStatus");
let hubPostSubmitting=false;
function updateHubPostButton(){
 const hasCustomMedia=!!window.JNComposerMedia?.has();
 if(hubPostButton)hubPostButton.disabled=hubPostSubmitting||(window.JNHubPhotos?.has()?!window.JNHubPhotos.ready():(!hubPostDraft?.value.trim()&&!hasCustomMedia));
 const cancel=document.getElementById("cancelPostComposer");if(cancel)cancel.disabled=hubPostSubmitting;
}
hubPostDraft?.addEventListener("input",updateHubPostButton);
hubPostButton?.addEventListener("click",async()=>{
 const body=hubPostDraft?.value.trim()||"";
 const hasPhotos=window.JNHubPhotos?.has();
 const hasCustomPhotos=!hasPhotos&&!!window.JNComposerMedia?.has();
 if(hubPostSubmitting||(!body&&!hasPhotos&&!hasCustomPhotos)||(hasPhotos&&!window.JNHubPhotos.ready()))return;
 hubPostSubmitting=true;
 updateHubPostButton();
 if(hubPostStatus)hubPostStatus.textContent=language==="my"?"Post တင်နေပါသည်…":"Publishing your post…";
 try{
  const identity=hubIdentity(),audience=document.getElementById('hubPostAudience')?.value||'family';
  let result;
  if(hasPhotos){
   result=await window.JNHubPhotos.publish(body,audience);
  }else if(hasCustomPhotos){
   if(!window.JNComposerMedia.isSavingToMemory()){
    throw Error(language==="my"?"ဓာတ်ပုံတင်ရန် အောက်က \"အမှတ်တရများသို့ သိမ်းရန်\" ခလုတ်ကို ဖွင့်ပြီး အယ်လ်ဘမ်ရွေးပေးပါ (Google Drive ချိတ်ထားရန် လိုအပ်ပါသည်)။":"To post photos here, turn on Save to Memory and choose an album (requires connected Google Drive).");
   }
   const albumName=await window.JNComposerMedia.ensureAlbumForPublish();
   if(!albumName)throw Error(language==="my"?"သိမ်းမည့် အယ်လ်ဘမ်ကို ရွေးပါ သို့မဟုတ် အသစ်ဖန်တီးပါ။":"Please choose or create an album first.");
   const files=window.JNComposerMedia.getFiles();
   let firstMemoryId="",pendingReview=0;
   for(const original of files){
    const captureMeta=memoryFileMime(original).startsWith("image/")?await extractLegacyUploadCaptureMeta(original):null;
    let f=original;
    if(memoryFileMime(f).startsWith("image/")&&window.JN_V8_MEMORY_COMPRESSION_READY===true&&typeof window.JN726Compress==="function"){
     const optimized=await window.JN726Compress(original,"memory");
     if(optimized.type==="image/webp"&&optimized.size>0&&optimized.size<=800000){
      f=new File([optimized],original.name.replace(/\.[^.]+$/,"")+".webp",{type:"image/webp",lastModified:original.lastModified});
     }
    }
    const [thumb,viewerImg]=await Promise.all([createMemoryThumbnail(f).catch(()=>null),createMemoryViewerImage(f).catch(()=>null)]);
    const uploaded=await uploadMemoryViaWorker(f,albumName,body.slice(0,280),thumb,viewerImg,"",null,captureMeta);
    if(uploaded?.visibleInGallery===false||["manual_review","pending_review"].includes(uploaded?.moderationStatus))pendingReview++;
    if(!firstMemoryId&&uploaded?.visibleInGallery!==false)firstMemoryId=uploaded?.mediaId||uploaded?.memory?.id||uploaded?.id||"";
   }
   if(pendingReview>0&&!firstMemoryId){
    window.JNComposerMedia.clear();
    throw Error(language==="my"?"တင်ထားသော ဓာတ်ပုံများသည် မိသားစုပိုင်ရှင်၏ စစ်ဆေးမှုကို စောင့်ဆိုင်းနေပါသည်။ ဆက်တင် → ပိုင်ရှင် စစ်ဆေးရန် တွင် ခွင့်ပြုပေးပါ။":"Uploaded photos are awaiting Owner Review in Settings → Owner Review before they can appear in Living Room.");
   }
   result=await window.JoyfulnestAPI.request("/family/hub/posts",{method:"POST",body:{body:body||albumName,audience,...(firstMemoryId?{memoryId:firstMemoryId}:{})}});
   window.JNComposerMedia.clear();
  }else{
   result=await window.JoyfulnestAPI.createFamilyHubPost(body,audience);
  }
  if(identity!==hubIdentity())return;
  if(document.getElementById('hubPostAudience'))document.getElementById('hubPostAudience').value='family';
  if(hubPostDraft.value.trim()===body){hubPostDraft.value="";document.getElementById("hubComposeEditor").hidden=true;}
  if(hubPostStatus)hubPostStatus.textContent=language==="my"?"Post ကို မိသားစုနဲ့ မျှဝေပြီးပါပြီ။":"Your post was shared with your family.";
  if(result?.post?.id){
   ++hubVersion;hubTarget=null;
   document.getElementById("hubFeed").setAttribute("aria-busy","false");
   if(!document.getElementById("familyHubPage").hidden){
    try{
     mergeHubPosts([{...result.post,audience}]);
     hubSyncStatus(true);
    }catch(error){
     console.warn("Post saved; feed rendering deferred",error);
     await loadFamilyHubPosts();
    }
   }
  }else await loadFamilyHubPosts();
 }catch(error){
  if(hubPostStatus)hubPostStatus.textContent=error.message|| (language==="my"?"Post တင်၍မရပါ။ ပြန်ကြိုးစားပါ။":"Could not publish the post. Please try again.");
 }finally{
  hubPostSubmitting=false;
  updateHubPostButton();
 }
});
updateHubPostButton();
document.getElementById("backToDashboard").addEventListener("click",()=>{
  if(window.currentJoyfulnestUser)showDashboard(window.currentJoyfulnestUser);
});

function showLoginPage(){
  delete document.documentElement.dataset.jnRole;
  document.documentElement.removeAttribute("data-jn-home-ready");
  document.getElementById("familySettingsPage").hidden=true;
  window.JoyfulnestRooms.hide();
  sendFamilyFinanceLogout();
  document.getElementById("publicContent").hidden=true;
  document.getElementById("familyHubPage").hidden=true;
  document.getElementById("memoriesPage").hidden=true;
  document.getElementById("familyFinancePage").hidden=true;
  document.getElementById("dashboard").hidden=true;
  document.getElementById("loginPage").hidden=false;
  window.scrollTo({top:0,behavior:"instant"});
  // Avoid opening the on-screen keyboard automatically on phones.
  if(!window.matchMedia("(max-width:650px)").matches){
    document.getElementById("email").focus({preventScroll:true});
  }
}
function showLandingPage(){
  delete document.documentElement.dataset.jnRole;
  document.documentElement.removeAttribute("data-jn-home-ready");
  document.getElementById("familySettingsPage").hidden=true;
  window.JoyfulnestRooms.hide();
  document.getElementById("familyFinancePage").hidden=true;
  document.getElementById("loginPage").hidden=true;
  document.getElementById("familyHubPage").hidden=true;
  document.getElementById("memoriesPage").hidden=true;
  document.getElementById("dashboard").hidden=true;
  document.getElementById("publicContent").hidden=false;
  window.scrollTo({top:0,behavior:"instant"});
}
document.querySelectorAll("[data-open-login]").forEach(link=>link.addEventListener("click",event=>{
  event.preventDefault();
  showLoginPage();
}));
document.getElementById("backToSite").addEventListener("click",event=>{
  event.preventDefault();
  showLandingPage();
});
async function checkExistingSession(){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),4500);
  try{
    const data=await window.JoyfulnestAPI.getCurrentUser({signal:controller.signal});
    if(data.waiting){window.JoyfulnestRegistration?.waiting(false,data);return;}
    if(data.authenticated){
      const appearanceReady=showDashboard(data.user,true);
      await Promise.race([Promise.resolve(appearanceReady),new Promise(resolve=>setTimeout(resolve,3500))]);
      if(window.joyfulnestDriveCallback==="connected"){showMemories();refreshDriveConnectionStatus();}
      else if(window.joyfulnestDriveCallback){
        showMemories();
        document.getElementById("drivePreviewMessage").textContent="Google Drive connection could not be completed. Please check the setup and try again.";
        driveOverlay.hidden=false;
      }else window.JoyfulnestRooms.restore();
    }else window.JoyfulnestSpace?.reset();
  }catch(error){
    // A failed session lookup falls back to the public landing page.
  }finally{
    clearTimeout(timeout);
    document.body.classList.remove("app-auth-pending");
  }
}
document.getElementById("backFromFamilyRoom").addEventListener("click",()=>{if(window.currentJoyfulnestUser)showDashboard(window.currentJoyfulnestUser);});
document.getElementById("homeAddMemory").addEventListener("click",async()=>{await showMemories();if(!document.getElementById("memoriesPage").hidden)showAlbumEditor(null,{origin:"home"});});
document.getElementById("homeAddNote").addEventListener("click",()=>{showFamilyHub();document.getElementById("openPostComposer").click();});
document.getElementById("logoutButton").addEventListener("click",async()=>{
  if(jnAppFullscreenAttempted&&document.fullscreenElement===document.documentElement)document.exitFullscreen?.().catch(()=>{});
  const button=document.getElementById("logoutButton");button.disabled=true;
  try{await window.JoyfulnestAPI.logout();}finally{delete document.documentElement.dataset.jnRole;document.documentElement.removeAttribute("data-jn-home-ready");sendFamilyFinanceLogout();window.currentJoyfulnestUser=null;window.dispatchEvent(new Event("jn-session-change"));window.JoyfulnestSpace?.reset();window.location.reload();}
});
document.getElementById("forgotLink").addEventListener("click",event=>event.preventDefault());
document.getElementById("year").textContent=new Date().getFullYear();
applyLanguage(language);applyTheme(theme);applyTypography();window.jnInitialSessionCheck=checkExistingSession();
window.JoyfulnestAppearance?.refresh();
window.JoyfulnestUploadSpacePhoto=async file=>{const [thumbnail,viewer]=await Promise.all([createMemoryThumbnail(file),createMemoryViewerImage(file)]);return uploadMemoryViaWorker(file,"Family Space Photos","",thumbnail,viewer)};
window.JoyfulnestSpace?.init();
window.addEventListener("focus",()=>{window.JoyfulnestAppearance?.refresh();window.JoyfulnestSpace?.refreshCopy();if(window.currentJoyfulnestUser&&!document.getElementById("familySettingsPage").hidden)return;window.JoyfulnestSpace?.load()});
window.addEventListener("joyfulnest:typography",()=>requestAnimationFrame(()=>document.querySelectorAll(".memory-fit-title").forEach(node=>node._memoryRefit?.())));
document.addEventListener("visibilitychange",()=>{if(!document.hidden){window.JoyfulnestAppearance?.refresh();window.JoyfulnestSpace?.refreshCopy();if(window.currentJoyfulnestUser&&document.getElementById("familySettingsPage").hidden)window.JoyfulnestSpace?.load()}});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{if(theme==="system")applyTheme("system")});


/* Mobile landing navigation: each section is a separate screen, not a scroll target. */
(function setupMobileLandingScreens(){
  const publicContent=document.getElementById("publicContent");
  const mobileQuery=window.matchMedia("(max-width:650px)");
  const navSpace=document.querySelector('.public-nav a[href="#our-space"]');
  const navStory=document.querySelector('.public-nav a[href="#about"]');
  function setView(view){
    publicContent.classList.remove("mobile-home-view","mobile-space-view","mobile-story-view");
    if(mobileQuery.matches){
      publicContent.classList.add(view==="space"?"mobile-space-view":view==="story"?"mobile-story-view":"mobile-home-view");
    }
    if(navSpace)navSpace.classList.toggle("is-current",mobileQuery.matches&&view==="space");
    if(navStory)navStory.classList.toggle("is-current",mobileQuery.matches&&view==="story");
  }
  document.querySelectorAll('#publicContent a[href="#our-space"],#publicContent a[href="#about"]').forEach(link=>{
    link.addEventListener("click",event=>{
      if(!mobileQuery.matches)return;
      event.preventDefault();
      setView(link.getAttribute("href")==="#our-space"?"space":"story");
    });
  });
  document.querySelector("#publicContent .brand").addEventListener("click",event=>{
    if(!mobileQuery.matches)return;
    event.preventDefault();
    setView("home");
  });
  document.getElementById("backToSite").addEventListener("click",()=>{
    if(mobileQuery.matches)setView("home");
  });
  const handleViewportChange=()=>setView("home");
  if(mobileQuery.addEventListener)mobileQuery.addEventListener("change",handleViewportChange);
  else mobileQuery.addListener(handleViewportChange);

  setView("home");
})();

/* Desktop Home peek: slides in after the visitor scrolls down. */
(function setupDesktopHomePeek(){
  const homePeek=document.getElementById("homePeek");
  const publicContent=document.getElementById("publicContent");
  const loginPage=document.getElementById("loginPage");
  const dashboard=document.getElementById("dashboard");
  const desktopQuery=window.matchMedia("(min-width:651px)");
  function update(){
    const visible=desktopQuery.matches&&!publicContent.hidden&&loginPage.hidden&&dashboard.hidden&&window.scrollY>320;
    homePeek.classList.toggle("is-visible",visible);
    homePeek.setAttribute("aria-hidden",String(!visible));
    homePeek.tabIndex=visible?0:-1;
  }
  homePeek.addEventListener("click",()=>window.scrollTo({top:0,behavior:"smooth"}));
  window.addEventListener("scroll",update,{passive:true});
  window.addEventListener("resize",update);
  update();
})();

async function renderOnThisDay(items,albums){
 const section=document.getElementById("onThisDayMemories"),grid=document.getElementById("onThisDayGrid");if(!section||!grid)return;
 const user=window.currentJoyfulnestUser,now=new Date(),mm=String(now.getMonth()+1).padStart(2,"0"),dd=String(now.getDate()).padStart(2,"0"),date=now.getFullYear()+"-"+mm+"-"+dd;
 let matches=items.filter(i=>i.mediaType==="image"&&/^\d{4}-\d{2}-\d{2}/.test(i.photoDate||"")&&i.photoDate.slice(5,10)===mm+"-"+dd&&Number(i.photoDate.slice(0,4))<now.getFullYear()).slice(0,12);
 try{const result=await window.JoyfulnestAPI.request("/memories/on-this-day?date="+encodeURIComponent(date));if(Array.isArray(result.memories))matches=result.memories;}catch{}
 if(window.currentJoyfulnestUser?.id!==user?.id)return;
 grid.replaceChildren(...matches.map(i=>{const card=createMemoryMediaCard(i,albums),year=document.createElement("small");year.textContent=(now.getFullYear()-Number(i.photoDate.slice(0,4)))+" years ago";card.append(year);return card;}));section.hidden=!matches.length;
}

function storageT(en,my){return language==="my"?my:en}
function storageText(tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n}
async function connectFamilyDrive(accountId=null,add=false){
 const query=add?"?mode=add":accountId?"?account="+encodeURIComponent(accountId):"";
 const result=await window.JoyfulnestAPI.request("/drive/connect"+query);
 if(!result.authorizationUrl)throw Error("Drive connection unavailable");
 location.href=result.authorizationUrl;
}
function renderDrivePool(data){
 const list=document.getElementById("familyDrivePool"),add=document.getElementById("addFamilyDrive");
 if(!list||!add)return;
 list.replaceChildren();
 const accounts=data.accounts||[];
 add.textContent=accounts.length?storageT("+ Add Drive","+ Drive ထည့်ရန်"):storageT("Connect Google Drive","Google Drive ချိတ်ရန်");
 add.disabled=accounts.length>=data.maxAccounts;
 add.onclick=async()=>{add.disabled=true;try{await connectFamilyDrive(null,accounts.length>0)}catch(e){settingsNotice(e.message,"error");add.disabled=false}};
 if(!accounts.length){list.append(storageText("p",storageT("Connect your Google Drive to save original memories.","မူရင်းအမှတ်တရများ သိမ်းရန် Google Drive ချိတ်ဆက်ပါ။")));return}
 for(const row of [...accounts].sort((a,b)=>Number(b.active)-Number(a.active)||Number(a.albumCount>0)-Number(b.albumCount>0))){
  const card=storageText("div","","drive-pool-account");
  card.append(storageText("strong",row.accountEmail||"Google Drive"));
  const badges=storageText("div","","drive-pool-badges");
  if(row.primary)badges.append(storageText("span",storageT("Original Drive","မူလ Drive"),"drive-pool-badge"));
  const role=row.active?"active":row.albumCount>0?"archive":"standby";
  badges.append(storageText("span",role==="active"?storageT("Active Drive","လက်ရှိ Drive"):role==="archive"?storageT("Archive Drive","အမှတ်တရအဟောင်း Drive"):storageT("Standby Drive","အရန် Drive"),"drive-pool-badge drive-role-"+role));
  badges.append(storageText("span",row.albumCount+" "+storageT("albums","Album"),"drive-pool-badge"));card.append(badges);
  if(row.status==="reconnect_required")badges.append(storageText("span",storageT("Reconnect required","ပြန်ချိတ်ရန်လိုအပ်သည်"),"drive-pool-badge drive-reconnect-warning"));
  const q=row.storage;
  if(q?.known){card.append(storageMeter(storageT("Google account storage","Google သိုလှောင်မှု"),q.used/1e9,q.limit/1e9," GB"));card.append(storageText("small",(q.free/1e9).toFixed(1)+" GB "+storageT("available","ကျန်ရှိ")+(q.blocked?storageT(" · Nearly full"," · ပြည့်လုနီးပါး"):"")));}
  else card.append(storageText("small",storageT("Capacity unavailable · reconnect or retry","သိုလှောင်မှုပမာဏ မရရှိသေးပါ · ပြန်ချိတ်ပါ")));
  const actions=storageText("div","","drive-pool-actions");
  const reconnect=storageText("button",storageT("Reconnect","ပြန်ချိတ်ရန်"),"drive-pool-button");reconnect.type="button";reconnect.onclick=async()=>{reconnect.disabled=true;try{await connectFamilyDrive(row.id)}catch(e){settingsNotice(e.message,"error");reconnect.disabled=false}};actions.append(reconnect);
  if(!row.active){const select=storageText("button",storageT("Use for new albums","Album အသစ်များအတွက် သုံးရန်"),"drive-pool-button is-primary");select.type="button";select.disabled=!q?.known||q.blocked;select.onclick=async()=>{select.disabled=true;try{await window.JoyfulnestAPI.request("/drive/pool",{method:"POST",body:{accountId:row.id}});settingsNotice(storageT("New album Drive updated. Existing albums are unchanged.","Album အသစ်သိမ်းမည့် Drive ပြောင်းပြီးပါပြီ။ Album အဟောင်းများ မပြောင်းပါ။"));await refreshFamilyStorage()}catch(e){settingsNotice(e.message,"error");select.disabled=false}};actions.append(select)}
  card.append(actions);list.append(card);
 }
}
let familyStorageVersion=0;
async function refreshFamilyStorage(user=window.currentJoyfulnestUser){
 const card=document.getElementById("familyStorageCard"),status=document.getElementById("photoCacheStatus"),btn=document.getElementById("archiveR2Photos"),pool=document.getElementById("familyDrivePool"),add=document.getElementById("addFamilyDrive");
 if(!card||!status||!btn||!pool||!add)return;
 const version=++familyStorageVersion;
 card.hidden=true;btn.disabled=true;add.disabled=true;
 if(user?.role!=="owner")return;
 card.hidden=false;status.textContent=storageT("Checking cache…","Cache စစ်ဆေးနေပါသည်…");pool.textContent=storageT("Checking Drive accounts…","Drive အကောင့်များ စစ်ဆေးနေပါသည်…");
 const [drives]=await Promise.allSettled([window.JoyfulnestAPI.request("/drive/pool")]);
 if(version!==familyStorageVersion||window.currentJoyfulnestUser?.id!==user.id)return;
 if(drives.status==="fulfilled")renderDrivePool(drives.value);else{pool.textContent=storageT("Drive status unavailable. Reopen Settings to retry.","Drive status မရရှိသေးပါ။ Settings ပြန်ဖွင့်ပါ။");}

 const callback=window.joyfulnestDriveCallback;if(callback){window.joyfulnestDriveCallback=null;settingsNotice(callback==="connected"?storageT("Google Drive connected successfully.","Google Drive ချိတ်ဆက်ပြီးပါပြီ။"):callback==="different_account"?storageT("Please reconnect using the original Google account.","မူလ Google အကောင့်ဖြင့် ပြန်ချိတ်ပါ။"):callback==="already_connected"?storageT("This account is already connected.","ဤအကောင့် ချိတ်ဆက်ထားပြီးဖြစ်ပါသည်။"):storageT("Drive connection was not completed. Please try again.","Drive ချိတ်ဆက်မှု မပြီးသေးပါ။ ပြန်စမ်းပါ။"),callback==="connected"?"success":"error");}
}
const archiveR2Button=document.getElementById("archiveR2Photos");
if(archiveR2Button){archiveR2Button.onclick=async()=>{if(!confirm("Release disposable R2 preview copies? Original memories remain in Google Drive. This does not verify or copy Drive files."))return;archiveR2Button.disabled=true;try{let result;do{result=await window.JoyfulnestAPI.request("/memories/archive-photos",{method:"POST"});}while(result.remaining&&result.released);settingsNotice(result.archived?"R2 preview copies released.":"Some cache copies remain; please try again later.");}catch(e){settingsNotice(e.message||"Archive unavailable","error");}finally{await refreshFamilyStorage();}};}

// Delegated press feedback for mouse, touch and keyboard; never delays actions.
(()=>{const timers=new WeakMap();function glow(e){const el=e.target instanceof Element?e.target.closest('button,[role="button"],summary'):null;if(!el||el.matches(':disabled,[aria-disabled="true"]'))return;clearTimeout(timers.get(el));el.classList.add('jn-press-glow');timers.set(el,setTimeout(()=>el.classList.remove('jn-press-glow'),420));}document.addEventListener('pointerdown',glow,{capture:true,passive:true});document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')glow(e);},true);})();

// Mobile home header follows scroll direction; the page shell is the sole vertical scroller.
(function(){
 const shell=document.querySelector(".page-shell"),home=document.getElementById("dashboard"),content=document.getElementById("familyHomeContent"),header=document.getElementById("jnHomeHeaderGroup");
 if(!shell||!home||!content||!header)return;
 const mobile=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)");
 let last=0,atBottom=false,touchY=null,upIntent=false;
 const bounds=()=>Math.max(0,shell.scrollHeight-shell.clientHeight);
 const clamped=()=>Math.min(bounds(),Math.max(0,shell.scrollTop));
 function setAway(away){header.classList.toggle("jn-home-header-away",away);header.inert=away;}
 function reset(){last=clamped();atBottom=false;upIntent=false;touchY=null;setAway(false);}
 shell.addEventListener("touchstart",e=>{touchY=e.touches[0]?.clientY??null;upIntent=false;},{passive:true});
 shell.addEventListener("touchmove",e=>{const y=e.touches[0]?.clientY;if(y==null||touchY==null)return;const delta=y-touchY;if(delta>8){upIntent=true;touchY=y;}else if(delta<-8){upIntent=false;touchY=y;}},{passive:true});
 shell.addEventListener("wheel",e=>{if(e.deltaY<-2)upIntent=true;else if(e.deltaY>2)upIntent=false;},{passive:true});
 shell.addEventListener("scroll",()=>{
   if(!mobile.matches||home.hidden||content.hidden){reset();return;}
   const max=bounds(),raw=shell.scrollTop,y=clamped(),delta=y-last;
   // Safari's elastic overscroll must not count as a reverse scroll.
   if(raw>max||y>=max-2&&max>24){atBottom=true;last=y;return;}
   if(raw<0){last=y;return;}
   if(atBottom){if(!upIntent){last=y;return;}if(y>max-10)return;atBottom=false;upIntent=false;}
   // Reveal only when approaching the top, not on a reverse scroll deep in the feed.
   if(y<=24||(y<=120&&delta<-10))setAway(false);
   else if(delta>6&&y>120&&!header.contains(document.activeElement))setAway(true);
   if(Math.abs(delta)>6||y<24)last=y;
 },{passive:true});
 header.addEventListener("focusin",()=>setAway(false));
 const observer=new MutationObserver(reset);for(const el of [home,content])observer.observe(el,{attributes:true,attributeFilter:["hidden"]});mobile.addEventListener("change",reset);
})();
