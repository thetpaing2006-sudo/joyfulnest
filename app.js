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
    footer:"မိသားစုအတူတကွ ပိုမိုနီးကပ်စေဖို့",theme:"အမှောင်",
    demoMessage:"Login စနစ်ကို မချိတ်ဆက်ရသေးပါ။ Preview အတွက်သာ ဖြစ်ပါတယ်။"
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
    footer:"A little closer, every day",theme:"Dark mode",
    demoMessage:"Authentication is not connected yet. This is a visual preview."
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
document.getElementById("loginForm").addEventListener("submit",event=>{
  event.preventDefault();
  document.getElementById("formMessage").textContent=translations[language].demoMessage;
});
document.getElementById("forgotLink").addEventListener("click",event=>event.preventDefault());
document.getElementById("year").textContent=new Date().getFullYear();
applyLanguage(language);applyTheme(theme);applyTypography();
if(theme==="system")matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>applyTheme("system"));
