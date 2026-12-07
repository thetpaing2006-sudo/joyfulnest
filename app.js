const translations = {
  my: {
    eyebrow:"မိသားစုအတွက် နွေးထွေးတဲ့ နေရာလေး",
    headline:"မိသားစုရဲ့ နေ့စဉ်ဘဝတွေကို<br><em>တစ်နေရာတည်းမှာ</em>",
    intro:"အမှတ်တရတွေ၊ အစီအစဉ်တွေ၊ နေ့စဉ်လုပ်စရာတွေနဲ့ မိသားစုဘဝကို ပိုမိုနီးကပ်စေမယ့် ကိုယ်ပိုင်နေရာလေး။",
    feature1:"အမှတ်တရများ",feature2:"မိသားစုအခန်းများ",feature3:"နေ့စဉ်အစီအစဉ်များ",
    welcome:"ပြန်လည်ကြိုဆိုပါတယ်",loginTitle:"သင့်မိသားစုအိမ်သို့ ဝင်ပါ",
    loginSubtitle:"သင့်မိသားစုက ဖိတ်ကြားထားသော အကောင့်ဖြင့် ဝင်ရောက်ပါ။",
    emailLabel:"အီးမေးလ်",passwordLabel:"စကားဝှက်",remember:"ဒီစက်မှာ မှတ်ထားရန်",
    forgot:"စကားဝှက်မေ့နေပါသလား?",signIn:"ဝင်ရောက်မည်",
    invite:"Joyfulnest သည် ဖိတ်ကြားထားသော မိသားစုဝင်များအတွက်သာ ဖြစ်သည်။",
    footer:"မိသားစုအတူတကွ ပိုမိုနီးကပ်စေဖို့",theme:"အမှောင်",
    demoMessage:"Login စနစ်ကို မချိတ်ဆက်ရသေးပါ။ Preview အတွက်သာ ဖြစ်ပါတယ်။"
  },
  en: {
    eyebrow:"A warmer little space for your family",
    headline:"Bring your family’s everyday life<br><em>closer together.</em>",
    intro:"A private place for memories, plans and everyday moments — bringing the people you love a little closer.",
    feature1:"Family memories",feature2:"Personal spaces",feature3:"Everyday plans",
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
applyLanguage(language);applyTheme(theme);
if(theme==="system")matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>applyTheme("system"));
