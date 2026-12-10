/* Closed list: no remote CSS or untrusted color strings. */
(function(global){
 const presets=Object.freeze([
  {
    "id": "forest",
    "name": "Forest & Gold",
    "description": "Deep evergreen · warm brass",
    "paper": "#202a26",
    "surface": "#29352f",
    "raised": "#35463b",
    "ink": "#f0eee7",
    "muted": "#b6c0b7",
    "line": "#465149",
    "accent": "#d8e0d4",
    "onAccent": "#26332f",
    "gold": "#e5b16e",
    "moss": "#a7b59f"
  },
  {
    "id": "midnight",
    "name": "Midnight Slate",
    "description": "Ink blue · mist · champagne",
    "paper": "#1c2532",
    "surface": "#263344",
    "raised": "#33465a",
    "ink": "#ecf1f6",
    "muted": "#b5c6d8",
    "line": "#4b6077",
    "accent": "#b8d7f0",
    "onAccent": "#192637",
    "gold": "#e8c38d",
    "moss": "#a1c7df"
  },
  {
    "id": "cocoa",
    "name": "Cocoa & Copper",
    "description": "Espresso · sand · copper",
    "paper": "#2a2422",
    "surface": "#382e2a",
    "raised": "#493b34",
    "ink": "#f6eee5",
    "muted": "#d0bfb0",
    "line": "#665448",
    "accent": "#e7cfb4",
    "onAccent": "#30251e",
    "gold": "#e2aa80",
    "moss": "#c6b197"
  },
  {
    "id": "plum",
    "name": "Velvet Plum",
    "description": "Aubergine · rose · lavender",
    "paper": "#272331",
    "surface": "#342e40",
    "raised": "#483c55",
    "ink": "#f4edf7",
    "muted": "#cabdd4",
    "line": "#65576f",
    "accent": "#dbcaed",
    "onAccent": "#292232",
    "gold": "#e9b2b9",
    "moss": "#c4acd9"
  }
].map(Object.freeze));
 const typeDefaults=Object.freeze({"myanmarHeading":"pauklay","myanmarBody":"pauklay","englishHeading":"playfair","englishBody":"dm-sans","headingScale":100,"bodyScale":100,"detailScale":100});
 const myanmarFonts=Object.freeze([{id:"pauklay",name:"Myanmar Pauklay",family:"JN Pauklay"},{id:"masterpiece",name:"Masterpiece Uni Round",family:"JN Masterpiece"},{id:"sanspro",name:"Myanmar Sans Pro",family:"JN Sans Pro"},{id:"pyidaungsu",name:"Pyidaungsu",family:"JN Pyidaungsu"},{id:"padauk",name:"Padauk",family:"JN Padauk"},{id:"noto-myanmar",name:"Noto Sans Myanmar",family:"JN Noto Myanmar"}]);
 const englishFonts=Object.freeze([{id:"playfair",name:"Playfair Display",family:"Playfair Display"},{id:"dm-serif",name:"DM Serif Display",family:"DM Serif Display"},{id:"georgia",name:"Georgia",family:"Georgia"},{id:"dm-sans",name:"DM Sans",family:"DM Sans"},{id:"inter",name:"Inter",family:"Inter"},{id:"system",name:"System Sans",family:"Arial"}]);
 const fontStack=(en,my)=>'"'+(englishFonts.find(f=>f.id===en)||englishFonts[0]).family+'", "'+(myanmarFonts.find(f=>f.id===my)||myanmarFonts[0]).family+'", sans-serif';
 const headingChoices=englishFonts.filter(f=>f.id!=="system"),bodyChoices=englishFonts.filter(f=>f.id!=="dm-serif");
 function normalizeTypography(input){
  const d={...typeDefaults};if(!input)return d;
  for(const k of ["myanmarHeading","myanmarBody"])if(myanmarFonts.some(f=>f.id===input[k]))d[k]=input[k];
  for(const [k,list] of [["englishHeading",headingChoices],["englishBody",bodyChoices]])if(list.some(f=>f.id===input[k]))d[k]=input[k];
  for(const k of ["headingScale","bodyScale","detailScale"])if(Number.isInteger(input[k])&&input[k]>=85&&input[k]<=125)d[k]=input[k];
  return d;
 }
 function applyTypography(input,target=document.documentElement){
  const d=normalizeTypography(input);
  const ui=fontStack(d.englishBody,d.myanmarBody),heading=fontStack(d.englishHeading,d.myanmarHeading);
  target.style.setProperty("--jn-type-ui",ui);target.style.setProperty("--jn-type-heading",heading);
  target.style.setProperty("--portal-ui",ui);target.style.setProperty("--portal-display",heading);
  for(const [k,role] of [["headingScale","heading"],["bodyScale","body"],["detailScale","detail"]])target.style.setProperty("--jn-type-"+role+"-scale",String(d[k]/100));
  return d;
 }
 const keys=["paper","surface","raised","ink","muted","line","accent","onAccent","gold","moss"];
 const get=id=>presets.find(p=>p.id===id)||presets[0];
 function apply(id,target=document.documentElement){
  const p=get(id);target.dataset.darkPalette=p.id;
  keys.forEach(key=>target.style.setProperty("--dark-"+key.replace(/[A-Z]/g,c=>"-"+c.toLowerCase()),p[key]));
  return p;
 }
 let pending=null;
 function refresh(){
  if(pending)return pending;
  pending=fetch("/api/platform/appearance",{cache:"no-store",credentials:"same-origin"})
   .then(r=>{if(!r.ok)throw Error("Appearance unavailable");return r.json()})
   .then(data=>{apply(data.darkPalette);if(data.typography)applyTypography(data.typography);return data})
   .catch(()=>null).finally(()=>{pending=null});
  return pending;
 }
 global.JoyfulnestAppearance=Object.freeze({presets,get,apply,refresh,typeDefaults,myanmarFonts,headingChoices,bodyChoices,normalizeTypography,applyTypography});
})(window);
