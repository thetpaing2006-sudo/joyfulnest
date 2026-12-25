(function(global){
 const $=id=>document.getElementById(id),catalog=global.JoyfulnestCopyCatalog;
 let themeApplying=false,themeSavingScope="",themeBaseline={};
 let copy={},current=null,identity="",loadVersion=0,heroVersion=0,heroSignature='',heroPromise=null,pickerField="",uploadField="",photos=[],shown=60,busy=false;
 const api=(path,options)=>global.JoyfulnestAPI.request(path,options);
 const userKey=()=>{const u=global.currentJoyfulnestUser;return u?u.familyId+"."+u.id:""};
 const translate=(en,my)=>document.documentElement.lang==="my"?my:en;
 const status=(msg,type="info")=>{for(const id of ["spaceCustomizationStatus","memoryHeroCoverStatus","profilePhotoViewerStatus"]){const el=$(id);if(el)el.textContent=msg}if(type!=="info")global.JoyfulnestSettingsNotice?.(msg,type)};
 function applyCopy(){
  const lang=document.documentElement.lang==="my"?"my":"en";
  document.querySelectorAll("[data-portal-copy]").forEach(el=>{const field=catalog.find(f=>f.key===el.dataset.portalCopy);if(!field)return;const value=copy[field.key]?.[lang];if(value){el.textContent=value;el.dataset.copyOverridden="true"}else if(!el.hasAttribute("data-i18n")||el.dataset.copyOverridden){el.textContent=field[lang];delete el.dataset.copyOverridden}});
  document.querySelectorAll("[data-custom-en]").forEach(el=>el.textContent=lang==="my"?el.dataset.customMy:el.dataset.customEn);
 }
 async function refreshCopy(){try{const r=await api("/platform/content");copy=r.copy||{};applyCopy()}catch{}}
 function media(el,url,fallback){
  if(!el)return;
  el.replaceChildren();if(!url){el.textContent=fallback||"✿";return;}
  const img=document.createElement("img");img.src=url;img.alt="";img.decoding="async";img.loading="lazy";img.onerror=()=>{if(img.parentNode===el)el.replaceChildren(fallback||"✿")};global.JoyfulnestCrop.image(img,global.JoyfulnestCrop.fromUrl(url));el.append(img);
 }
 function renderHero(photo){
  const signature=JSON.stringify([userKey(),photo]);if(signature===heroSignature&&heroPromise)return heroPromise;
  heroSignature=signature;heroPromise=renderHeroOnce(photo);return heroPromise;
 }
 async function renderHeroOnce(photo){
  const hero=document.querySelector("#memoryAlbumsHeading .mnf-hero");if(!hero)return false;
  const version=++heroVersion,key=userKey(),old=hero.querySelector(".memory-hero-photo");
  if(!photo){old?.remove();hero.classList.add("family-cover-default");hero.classList.remove("family-custom-cover","family-cover-rendered","family-cover-pending");hero.style.removeProperty("--family-cover-image");return true}
  hero.classList.remove('family-cover-default');hero.classList.add('family-cover-pending');old?.remove();
  const crop=global.JoyfulnestCrop.fromUrl(photo.coverUrl||photo.url);
  const urls=[photo.coverUrl,photo.url,"/api/memories/"+encodeURIComponent(photo.id)+"/content","/api/memories/"+encodeURIComponent(photo.id)+"/thumbnail"].filter(Boolean).map(url=>url.split("#")[0]);
  const img=document.createElement("img");img.className="memory-hero-photo";img.dataset.mediaId=photo.id||"";img.alt="";img.setAttribute("aria-hidden","true");
  for(const url of [...new Set(urls)]){
   const loaded=await new Promise(resolve=>{img.onload=()=>resolve(true);img.onerror=()=>resolve(false);img.src=url;if(img.complete)resolve(img.naturalWidth>0)});
   if(version!==heroVersion||key!==userKey())return false;
   if(loaded){global.JoyfulnestCrop.image(img,crop);old?.remove();hero.prepend(img);hero.classList.add("family-custom-cover","family-cover-rendered");hero.classList.remove("family-cover-pending");hero.style.removeProperty("--family-cover-image");return true}
  }
  heroSignature='';return false
 }
 function themeValues(scope){return {lightPalette:$(scope+"LightPalette").value||null,darkPalette:$(scope+"DarkPalette").value||null,surfaceStyle:$(scope+"SurfaceStyle").value||null}}
 function themeDirty(scope){return !!themeBaseline[scope]&&JSON.stringify(themeValues(scope))!==JSON.stringify(themeBaseline[scope])}
 function syncThemeButtons(){document.querySelectorAll("[data-save-theme]").forEach(btn=>{const scope=btn.dataset.saveTheme;btn.disabled=busy||!themeDirty(scope)||scope==="family"&&!current?.canManage;btn.classList.toggle("is-dirty",!btn.disabled);for(const suffix of ["LightPalette","DarkPalette","SurfaceStyle"])$(scope+suffix).disabled=busy||!themeBaseline[scope];const reset=$(scope+"ThemeReset");if(reset)reset.disabled=busy||!themeDirty(scope)});document.querySelectorAll("[data-photo-clear]").forEach(btn=>{const field=btn.dataset.photoClear,photo=field.startsWith("roomPhoto")?current?.family.roomPhotos?.[Number(field.slice(9))]:current?.[photoScope(field)]?.[field];btn.disabled=busy||!photo});document.querySelectorAll("[data-photo-upload],[data-photo-pick]").forEach(btn=>btn.disabled=busy||!current)}
 function apply(){
  const c=current;if(!c?.family||!c?.member||identity!==userKey())return;
  const u=global.currentJoyfulnestUser;
  global.JoyfulnestAppearance?.setFamilyPalettes(null,null);
  document.documentElement.dataset.surfaceStyle="standard";
  global.JoyfulnestAppearance?.rememberTheme(identity,document.documentElement.dataset.surfaceStyle);
  media($("familySpaceAvatar"),c.family.familyPhoto?.url,"✿");media($("familyProfilePreview"),c.family.familyPhoto?.url,"✿");
  const initial=(u?.displayName||"J").trim().charAt(0);
  media($("personalProfilePreview"),c.member.profilePhoto?.url,initial);
  media($("hubComposerAvatar"),c.member.profilePhoto?.url,initial);
  const av=$("dashboardMemberAvatar");if(av){av.hidden=false;media(av,c.member.profilePhoto?.url,initial);}
  const utAv=document.querySelector("#jn-unified-topbar .jn-ut-avatar");if(utAv)media(utAv,c.member.profilePhoto?.url,initial);
  global.dispatchEvent(new CustomEvent("jn-member-photo-change",{detail:{userId:u?.id||null,url:c.member.profilePhoto?.url||null}}));
  const hero=document.querySelector("#memoryAlbumsHeading .mnf-hero"),cover=c.family.coverPhoto?.coverUrl;
  const heroControls=$("memoryHeroCoverControls");if(heroControls)heroControls.hidden=!c.canManage;
  const heroReady=renderHero(c.family.coverPhoto);
  media($("spaceCoverPreview"),cover,translate("Default cover","မူလမျက်နှာဖုံး"));
  $("spaceSharedSettings").hidden=!c.canManage;$("familyNameSettings").hidden=u?.role!=="owner";const cards=document.querySelector(".family-card-photos");if(cards)cards.hidden=!c.canManage;
  themeApplying=true;for(const scope of ["family","member"]){const preserve=scope!==themeSavingScope&&themeDirty(scope);themeBaseline[scope]={lightPalette:c[scope].lightPalette||null,darkPalette:c[scope].darkPalette||null,surfaceStyle:c[scope].surfaceStyle||null};if(!preserve){for(const [key,suffix] of [["lightPalette","LightPalette"],["darkPalette","DarkPalette"],["surfaceStyle","SurfaceStyle"]]){const select=$(scope+suffix);select.value=themeBaseline[scope][key]||"";select.dispatchEvent(new Event("change"));}}}themeApplying=false;syncThemeButtons();
  global.JoyfulnestEditorial?.roomPhotos(c.family.roomPhotos);
  applyCopy();if($("profilePhotoViewer")?.open)renderProfileViewer();return heroReady;
 }
 function reset(preserveTheme=false){if(!preserveTheme){try{localStorage.removeItem("jn-theme-startup-v1")}catch{}}const profileViewer=$("profilePhotoViewer");if(profileViewer?.open)profileViewer.close();$("profilePhotoViewerImage")?.removeAttribute("src");delete document.documentElement.dataset.surfaceStyle;global.JoyfulnestEditorial?.clearPresence();heroVersion++;heroSignature='';heroPromise=null;document.querySelector("#memoryAlbumsHeading .memory-hero-photo")?.remove();document.querySelector("#memoryAlbumsHeading .mnf-hero")?.classList.remove("family-cover-rendered");const heroControls=$("memoryHeroCoverControls");if(heroControls){heroControls.hidden=true;heroControls.querySelector("details").open=false;}if($("memoryHeroCoverStatus"))$("memoryHeroCoverStatus").textContent="";global.JoyfulnestEditorial?.roomPhotos([]);current=null;identity="";themeBaseline={};syncThemeButtons();loadVersion++;media($("familySpaceAvatar"),null,"✿");media($("familyProfilePreview"),null,"✿");media($("personalProfilePreview"),null,"✿");media($("hubComposerAvatar"),null,"✿");const av=$("dashboardMemberAvatar");if(av){av.hidden=false;media(av,null,(global.currentJoyfulnestUser?.displayName||"J").trim().charAt(0).toUpperCase())}const utAv=document.querySelector("#jn-unified-topbar .jn-ut-avatar");if(utAv)media(utAv,null,(global.currentJoyfulnestUser?.displayName||"J").trim().charAt(0).toUpperCase());$("spaceSharedSettings").hidden=true;global.JoyfulnestAppearance?.setFamilyPalettes(null,null);const hero=document.querySelector("#memoryAlbumsHeading .mnf-hero");hero?.classList.remove("family-custom-cover","family-cover-default","family-cover-rendered");hero?.classList.add("family-cover-pending");hero?.style.removeProperty("--family-cover-image");}
 async function load(){
  const key=userKey();if(!key&&document.body.classList.contains("app-auth-pending"))return;if(!key||global.currentJoyfulnestUser?.role==="guest"){reset();return}
  if(key!==identity){reset(true);identity=key;global.JoyfulnestAppearance?.restoreTheme(key);}
  $("familyNameSettings").hidden=global.currentJoyfulnestUser.role!=="owner";
  const seq=++loadVersion;try{const data=await api("/family/appearance");if(seq!==loadVersion||key!==userKey())return;current=data;apply()}catch(e){if(key===userKey()&&!$("familySettingsPage").hidden)status(e.message)}
 }
 async function save(scope,patch){
  if(busy)return;const key=userKey();busy=true;syncThemeButtons();status(translate("Saving…","သိမ်းဆည်းနေသည်…"));
  try{const data=await api("/family/appearance",{method:"PATCH",body:{scope,patch}});if(key!==userKey())return;loadVersion++;current=data;const ready=apply();if(Object.prototype.hasOwnProperty.call(patch,"coverPhoto")&&!(await ready)){if(key===userKey())status(translate("Saved, but the cover image could not load. Please try another photo.","သိမ်းပြီးပါပြီ။ သို့သော် မျက်နှာဖုံးပုံ ဖွင့်၍မရပါ။ အခြားပုံရွေးကြည့်ပါ။"),"error");return}if(key===userKey()){status(translate("Saved successfully.","အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ။"),"success");const notice=$("memoryHeroCoverStatus");if(notice){const message=notice.textContent;setTimeout(()=>{if(notice.textContent===message)notice.textContent=""},3000)}return true}}catch(e){status(e.message,"error")}finally{busy=false;syncThemeButtons()}return false
 }
 function widePhoto(field){return field==="coverPhoto"||field.startsWith("roomPhoto")}
 function photoRatio(field){return field.startsWith("roomPhoto")?3.8:field==="coverPhoto"?(()=>{const h=document.querySelector("#memoryAlbumsHeading .mnf-hero");return h?.clientHeight&&h.clientWidth?Math.max(.6,Math.min(5,h.clientWidth/h.clientHeight)):2.5})():1}
 function photoScope(field){return field==="profilePhoto"?"member":"family"}
 function renderPicker(){
  const q=$("spacePhotoSearch").value.trim().toLowerCase(),filtered=photos.filter(p=>[(p.caption||""),(p.fileName||"")].join(" ").toLowerCase().includes(q));const host=$("spacePhotoGrid");host.replaceChildren();
  if(!filtered.length){host.textContent=translate("No matching photos. Upload a photo first.","ပုံမတွေ့ပါ။ ပုံအသစ်တင်နိုင်ပါသည်။");}
  filtered.slice(0,shown).forEach(p=>{const button=document.createElement("button");button.type="button";button.className="space-photo-option";const image=document.createElement("img");image.src=p.thumbnailUrl||p.contentUrl;image.loading="lazy";image.alt=p.caption||p.fileName||"Family photo";image.onerror=()=>{if(image.src!==new URL(p.contentUrl,location.origin).href)image.src=p.contentUrl;else button.disabled=true};const label=document.createElement("span");label.textContent=p.caption||p.fileName||"Photo";const frame=document.createElement("span");frame.className="space-photo-thumb";frame.append(image);button.append(frame,label);button.onclick=async()=>{const field=pickerField,key=userKey(),prev=field.startsWith("roomPhoto")?current?.family.roomPhotos?.[Number(field.slice(9))]:current?.[photoScope(field)]?.[field];const crop=await global.JoyfulnestCrop.edit(p.viewerUrl||p.contentUrl||p.thumbnailUrl,{round:!widePhoto(field),ratio:photoRatio(field),initial:prev?.id===p.id?global.JoyfulnestCrop.fromUrl(prev.url):null});if(!crop||key!==userKey())return;$("spacePhotoDialog").close();save(photoScope(field),{[field]:{id:p.id,crop}})};host.append(button)});$("spacePhotoMore").hidden=filtered.length<=shown;
 }
 function supported(p){return /^image\/(jpeg|png|webp|gif|avif)$/i.test(p.mimeType||"")&&!p.isVideo}
 async function pick(field){
  pickerField=field;const dialog=$("spacePhotoDialog");$("spacePhotoSearch").value="";$("spacePhotoGrid").textContent=translate("Loading photos…","ဓာတ်ပုံများ ဖတ်နေသည်…");$("spacePhotoMore").hidden=true;dialog.showModal();const key=userKey();try{photos=(await global.JoyfulnestAPI.listMemories()).filter(supported);if(key!==userKey()||!dialog.open)return;shown=60;renderPicker()}catch(e){$("spacePhotoGrid").textContent=e.message}
 }
 function renderProfileViewer(){
  const dialog=$("profilePhotoViewer");if(!dialog?.open)return;
  const photo=current?.member?.profilePhoto, name=global.currentJoyfulnestUser?.displayName||"";
  $("profilePhotoViewerName").textContent=name;
  const image=$("profilePhotoViewerImage"),empty=$("profilePhotoViewerEmpty"),url=photo?.coverUrl||photo?.url;
  image.hidden=!url;empty.hidden=!!url;
  if(url){const src=url.split("#")[0];if(image.getAttribute("src")!==src)image.src=src;}else{image.removeAttribute("src");empty.textContent=name.trim().charAt(0)||"✿";}
  $("profilePhotoViewerCrop").disabled=!photo?.id;
 }
 function openProfileViewer(){
  if(!userKey()||global.currentJoyfulnestUser?.role==="guest")return;
  const dialog=$("profilePhotoViewer");if(dialog.open)return;
  $("profilePhotoViewerStatus").textContent="";$("profilePhotoViewerEdit").hidden=true;$("profilePhotoViewerEditToggle").setAttribute("aria-expanded","false");dialog.showModal();renderProfileViewer();
  if(!current)load();
 }
 function initProfileViewer(){
  const dialog=$("profilePhotoViewer");document.body.append(dialog);
  for(const id of ["personalProfilePreview","dashboardMemberAvatar","hubComposerAvatar"]){
   const el=$(id);if(!el)continue;el.removeAttribute("aria-hidden");el.setAttribute("role","button");el.tabIndex=0;el.setAttribute("aria-label",translate("View profile photo","ကိုယ်ရေးပုံ ကြည့်ရန်"));el.classList.add("profile-photo-trigger");el.addEventListener("click",e=>{e.stopPropagation();openProfileViewer()});el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();openProfileViewer()}});
  }
  $("profilePhotoViewerClose").onclick=()=>dialog.close();
  $("profilePhotoViewerImage").onerror=()=>{$("profilePhotoViewerStatus").textContent=translate("Photo could not be loaded.","ပုံဖွင့်၍ မရပါ။")};
  $("profilePhotoViewerEditToggle").onclick=()=>{const panel=$("profilePhotoViewerEdit");panel.hidden=!panel.hidden;$("profilePhotoViewerEditToggle").setAttribute("aria-expanded",String(!panel.hidden))};
  $("profilePhotoViewerUpload").onclick=()=>{if(!busy){uploadField="profilePhoto";$("spacePhotoInput").click()}};
  $("profilePhotoViewerMemory").onclick=()=>{if(!busy)pick("profilePhoto")};
  $("profilePhotoViewerCrop").onclick=async()=>{if(busy)return;const photo=current?.member?.profilePhoto,key=userKey();if(!photo?.id)return;const crop=await global.JoyfulnestCrop.edit(photo.coverUrl||photo.url,{round:true,ratio:1,initial:global.JoyfulnestCrop.fromUrl(photo.url)});if(crop&&key===userKey())await save("member",{profilePhoto:{id:photo.id,crop}})};
 }
 function init(){
  for(const id of ["spacePhotoDialog","spacePhotoInput"]){const el=$(id);if(el)document.body.append(el)}
  const app=global.JoyfulnestAppearance;
  for(const scope of ["family","member"])for(const mode of ["light","dark"]){const select=$(scope+mode[0].toUpperCase()+mode.slice(1)+"Palette");if(!select)continue;const options=mode==="light"?app.lightPresets:app.presets;select.add(new Option(scope==="family"?"Use platform default":"Use family default",""));for(const p of options)select.add(new Option(p.name,p.id));const preview=document.createElement("div");preview.className="space-theme-swatch";select.after(preview);const update=()=>{const choice=options.find(p=>p.id===select.value);preview.replaceChildren();if(choice)for(const color of [choice.paper,choice.surface,choice.accent,choice.gold]){const swatch=document.createElement("span");swatch.style.background=color;preview.append(swatch)}};select.addEventListener("change",update);update()}
  for(const scope of ["family","member"])for(const suffix of ["LightPalette","DarkPalette","SurfaceStyle"])$(scope+suffix).addEventListener("change",()=>{if(!themeApplying)syncThemeButtons()});
  document.querySelectorAll("[data-save-theme]").forEach(btn=>{btn.disabled=true;const reset=document.createElement("button");reset.type="button";reset.id=btn.dataset.saveTheme+"ThemeReset";reset.textContent=translate("Reset changes","ပြောင်းလဲမှု ပြန်ထားရန်");reset.dataset.customEn="Reset changes";reset.dataset.customMy="ပြောင်းလဲမှု ပြန်ထားရန်";btn.after(reset);reset.onclick=()=>{const scope=btn.dataset.saveTheme;if(!themeBaseline[scope])return;for(const [key,suffix] of [["lightPalette","LightPalette"],["darkPalette","DarkPalette"],["surfaceStyle","SurfaceStyle"]]){$(scope+suffix).value=themeBaseline[scope][key]||"";$(scope+suffix).dispatchEvent(new Event("change"))}syncThemeButtons()};btn.onclick=async()=>{const scope=btn.dataset.saveTheme;if(busy||!themeDirty(scope))return;themeSavingScope=scope;try{const saved=await save(scope,themeValues(scope));if(saved&&!$("familySettingsPage").hidden&&!global.JoyfulnestSettingsHasChanges?.())$("backFromFamilySettings").click()}finally{themeSavingScope="";syncThemeButtons()}}});
  document.querySelectorAll("[data-photo-pick]").forEach(btn=>btn.onclick=()=>{btn.closest("details")?.removeAttribute("open");pick(btn.dataset.photoPick)});
  document.querySelectorAll("[data-photo-clear]").forEach(btn=>btn.onclick=()=>{btn.closest("details")?.removeAttribute("open");save(photoScope(btn.dataset.photoClear),{[btn.dataset.photoClear]:null})});
  document.querySelectorAll("[data-photo-upload]").forEach(btn=>btn.onclick=()=>{if(!busy){btn.closest("details")?.removeAttribute("open");uploadField=btn.dataset.photoUpload;$("spacePhotoInput").click()}});
  $("spacePhotoClose").onclick=()=>$("spacePhotoDialog").close();$("spacePhotoSearch").oninput=()=>{shown=60;renderPicker()};$("spacePhotoMore").onclick=()=>{shown+=60;renderPicker()};
  $("spacePhotoInput").onchange=async e=>{
   const file=e.target.files?.[0];e.target.value="";if(!file||busy)return;const field=uploadField,key=userKey();
   if(!/^image\/(jpeg|png|webp|gif|avif)$/i.test(file.type)||file.size>16*1024*1024){status(translate("Choose a supported image under 16 MB.","16 MB အောက် ပုံဖိုင်တစ်ခု ရွေးပါ။"),"error");return}
   const temporary=URL.createObjectURL(file);let crop;try{crop=await global.JoyfulnestCrop.edit(temporary,{round:!widePhoto(field),ratio:photoRatio(field)})}finally{URL.revokeObjectURL(temporary)}if(!crop||key!==userKey())return;
   busy=true;syncThemeButtons();status(translate("Uploading photo…","ပုံတင်နေသည်…"));
   try{if(field==="profilePhoto"){const form=new FormData();form.append("file",file);form.append("crop",JSON.stringify(crop));const response=await fetch("/api/family/appearance/profile-photo",{method:"POST",credentials:"same-origin",body:form});const data=await response.json();if(!response.ok)throw Error(data.error||"Profile photo upload failed.");if(key!==userKey())return;if(!data.member?.profilePhoto?.url)throw Error("Profile photo was not saved.");loadVersion++;identity=key;current=data;apply();status(translate("Profile photo saved.","ကိုယ်ရေးပုံ သိမ်းပြီးပါပြီ။"),"success");return;}const result=await global.JoyfulnestUploadSpacePhoto(file);if(key!==userKey())return;busy=false;await save(photoScope(field),{[field]:{id:result.mediaId,crop}});}catch(err){status(err.message,"error")}finally{busy=false;syncThemeButtons()}
  };
  initProfileViewer();refreshCopy();applyCopy();syncThemeButtons();
 }
 global.JoyfulnestSpace=Object.freeze({init,load,apply,reset,applyCopy,refreshCopy,media,profilePhotoUrl:()=>identity===userKey()?(current?.member?.profilePhoto?.url||null):null,hasChanges:()=>themeDirty("member")||themeDirty("family"),isSaving:()=>busy,discardChanges:()=>{themeBaseline={};if(current)apply()}});
})(window);
