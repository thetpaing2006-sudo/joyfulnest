const translations = {
  my: {
    eyebrow:"သင့်မိသားစုအတွက် ကိုယ်ပိုင်နေရာလေး",
    headline:"သင့်မိသားစုအတွက်<br><em>ကိုယ်ပိုင်ကမ္ဘာလေးတစ်ခု။</em>",
    intro:"မိသားစုရဲ့ နေ့စဉ်ဘဝကို ပိုမိုစည်းလုံးပြီး အမှတ်တရတွေကို အတူတူဖန်တီးလိုက်ပါ။",
    feature1:"မိသားစုအမှတ်တရများ",feature1Desc:"ဓာတ်ပုံ၊ ဗီဒီယိုနှင့် မျှဝေမှုများ",
    feature2:"နေ့စဉ်အစီအစဉ်များ",feature2Desc:"Calendar နှင့် လုပ်စရာများ",
    feature3:"စားသောက်ရေး",feature3Desc:"Menu၊ Recipe နှင့် Grocery List",
    feature4:"မိသားစုငွေကြေး",feature4Desc:"ဝင်ငွေ၊ ထွက်ငွေနှင့် Saving",
    feature5:"တစ်ဦးချင်းကိုယ်ပိုင်နေရာများ",feature5Desc:"မိသားစုဝင်တိုင်းအတွက် ကိုယ်ပိုင်အခန်းနှင့် လုပ်ဆောင်စရာများ",
    brandLine:"YOUR FAMILY · YOUR SPACE · YOUR MEMORIES",
    welcome:"ပြန်လည်ကြိုဆိုပါတယ်",loginTitle:"သင့်မိသားစုအိမ်သို့ ဝင်ပါ",
    loginSubtitle:"သင့်မိသားစုက ဖိတ်ကြားထားသော အကောင့်ဖြင့် ဝင်ရောက်ပါ။",
    emailLabel:"အီးမေးလ်",passwordLabel:"စကားဝှက်",remember:"ဒီစက်မှာ မှတ်ထားရန်",
    forgot:"စကားဝှက်မေ့နေပါသလား?",signIn:"ဝင်ရောက်မည်",
    invite:"Joyfulnest သည် ဖိတ်ကြားထားသော မိသားစုဝင်များအတွက်သာ ဖြစ်သည်။",
    footer:"မိသားစုအတူတကွ ပိုမိုနီးကပ်စေဖို့",backHome:"ပင်မစာမျက်နှာသို့ ပြန်သွားရန်",theme:"အမှောင်",
    demoMessage:"Login စနစ်ကို မချိတ်ဆက်ရသေးပါ။ Preview အတွက်သာ ဖြစ်ပါတယ်。",
    signingIn:"ဝင်ရောက်နေပါသည်...",loginFailed:"အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်။",
    loginError:"ယခုအချိန်တွင် ဝင်ရောက်၍မရပါ။ ခဏနေမှ ထပ်ကြိုးစားပါ။",loginSuccess:"အောင်မြင်စွာ ဝင်ရောက်ပြီးပါပြီ။"
  },
  en: {
    eyebrow:"A private little space for your family",
    headline:"A little world<br><em>for your family.</em>",
    intro:"Bring everyday family life closer together and create more memories, side by side.",
    feature1:"Family memories",feature1Desc:"Photos, videos and sharing",
    feature2:"Everyday plans",feature2Desc:"Calendar and to-dos",
    feature3:"Dining & kitchen",feature3Desc:"Menus, recipes and grocery lists",
    feature4:"Family finances",feature4Desc:"Income, expenses and savings",
    feature5:"Personal spaces",feature5Desc:"A private room and activities for every family member",
    brandLine:"YOUR FAMILY · YOUR SPACE · YOUR MEMORIES",
    welcome:"WELCOME BACK",loginTitle:"Come on in",
    loginSubtitle:"Sign in with the account invited by your family.",
    emailLabel:"Email address",passwordLabel:"Password",remember:"Remember me",
    forgot:"Forgot password?",signIn:"Sign in",
    invite:"Joyfulnest is a private space for invited family members only.",
    footer:"A little closer, every day",backHome:"Back to home",theme:"Dark mode",
    demoMessage:"Authentication is not connected yet. This is a visual preview.",
    signingIn:"Signing in...",loginFailed:"The email or password is incorrect.",
    loginError:"Unable to sign in right now. Please try again.",loginSuccess:"Signed in successfully."
  }
};
const root=document.documentElement;
/* Apply typography saved from the Admin Preview on this browser. */
const typographyDefaults={
  bodyFont:"MyanmarSansPro/MyanmarSansPro.ttf",
  headingFont:"MasterpieceUniRound/MasterpieceUniRound.ttf",
  englishBody:"Inter",
  englishHeading:"DM Serif Display"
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
const loadedEnglishFonts=new Set(["Inter","DM Serif Display"]);
function loadEnglishFont(name){
  if(!name||["Arial","system-ui","Georgia"].includes(name)||loadedEnglishFonts.has(name))return;
  const link=document.createElement("link");link.rel="stylesheet";
  link.href="https://fonts.googleapis.com/css2?family="+encodeURIComponent(name).replace(/%20/g,"+")+"&display=swap";
  document.head.appendChild(link);loadedEnglishFonts.add(name);
}
function applyTypography(){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem("joyfulnest-font-preview")||"{}")||{};}catch(error){}
  const settings={...typographyDefaults,...saved};
  const mmBody=loadMyanmarFont(settings.bodyFont,"body");
  const mmHeading=loadMyanmarFont(settings.headingFont,"heading");
  loadEnglishFont(settings.englishBody);loadEnglishFont(settings.englishHeading);
  root.style.setProperty("--font-myanmar-body",'"'+mmBody+'"');
  root.style.setProperty("--font-myanmar-heading",'"'+mmHeading+'"');
  root.style.setProperty("--font-english-ui",'"'+settings.englishBody+'"');
  root.style.setProperty("--font-english-heading",'"'+settings.englishHeading+'"');
}

const languageButtons=[...document.querySelectorAll("[data-language]")];
const themeToggle=document.getElementById("themeToggle");
const themeIcon=document.querySelector(".theme-icon");
let language=localStorage.getItem("joyfulnest-language")||"my";
let theme=localStorage.getItem("joyfulnest-theme")||"system";
function applyLanguage(next){
  language=next;localStorage.setItem("joyfulnest-language",next);
  root.lang=next;
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    const key=el.dataset.i18n;
    if(translations[next][key])el.innerHTML=translations[next][key];
  });
  languageButtons.forEach(btn=>btn.classList.toggle("active",btn.dataset.language===next));
  document.getElementById("email").placeholder=next==="my"?"name@example.com":"name@example.com";
}
function applyTheme(next){
  theme=next;localStorage.setItem("joyfulnest-theme",next);
  const resolved=next==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):next;
  root.dataset.theme=resolved;
  themeIcon.textContent=resolved==="dark"?"☀":"☾";
  const themeLabel=themeToggle.querySelector(".theme-label");
  if(themeLabel)themeLabel.textContent=resolved==="dark"?"Light mode":"Dark mode";
  themeToggle.setAttribute("aria-label",resolved==="dark"?"Switch to light mode":"Switch to dark mode");
}
languageButtons.forEach(btn=>btn.addEventListener("click",()=>applyLanguage(btn.dataset.language)));
themeToggle.addEventListener("click",()=>applyTheme((root.dataset.theme||"light")==="dark"?"light":"dark"));
document.getElementById("showPassword").addEventListener("click",()=>{
  const field=document.getElementById("password");
  field.type=field.type==="password"?"text":"password";
});
document.getElementById("loginForm").addEventListener("submit",async event=>{
  event.preventDefault();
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
    const response=await fetch("/api/auth/login",{
      method:"POST",credentials:"same-origin",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({email,password})
    });
    if(!response.ok){
      message.textContent=response.status===401||response.status===400
        ?translations[language].loginFailed:translations[language].loginError;
      message.className="form-message show error";
      return;
    }
    message.textContent=translations[language].loginSuccess;
    message.className="form-message show success";
    const result=await response.json();
    setTimeout(()=>showDashboard(result.user),450);
    form.reset();
  }catch(error){
    message.textContent=translations[language].loginError;
    message.className="form-message show error";
  }finally{
    button.disabled=false;
    button.querySelector("[data-i18n]").textContent=originalLabel;
  }
});
function showDashboard(user){
  document.getElementById("publicContent").hidden=true;
  document.getElementById("loginPage").hidden=true;
  document.getElementById("dashboard").hidden=false;
  document.getElementById("dashboardTitle").textContent=(language==="my"?"မင်္ဂလာပါ၊ ":"Welcome, ")+(user.displayName||"");
  document.getElementById("dashboardSubtitle").textContent=language==="my"?"Joyfulnest မိသားစုအိမ်မှ ကြိုဆိုပါတယ်။":"Welcome to your Joyfulnest family space.";
  document.getElementById("familyName").textContent=user.familyName||"Family";
  document.getElementById("memberName").textContent=(user.role||"member").replace("_"," ");
  document.getElementById("logoutButton").textContent=language==="my"?"ထွက်မည်":"Sign out";
}
function showLoginPage(){
  document.getElementById("publicContent").hidden=true;
  document.getElementById("loginPage").hidden=false;
  window.scrollTo({top:0,behavior:"instant"});
  document.getElementById("email").focus({preventScroll:true});
}
function showLandingPage(){
  document.getElementById("loginPage").hidden=true;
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
  try{const response=await fetch("/api/auth/me",{credentials:"same-origin"});if(response.ok){const data=await response.json();if(data.authenticated)showDashboard(data.user);}}catch(error){}
}
document.getElementById("logoutButton").addEventListener("click",async()=>{
  const button=document.getElementById("logoutButton");button.disabled=true;
  try{await fetch("/api/auth/logout",{method:"POST",credentials:"same-origin"});}finally{window.location.reload();}
});
document.getElementById("forgotLink").addEventListener("click",event=>event.preventDefault());
document.getElementById("year").textContent=new Date().getFullYear();
applyLanguage(language);applyTheme(theme);applyTypography();checkExistingSession();
if(theme==="system")matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>applyTheme("system"));
