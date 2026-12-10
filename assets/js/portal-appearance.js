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
 const myanmarFonts=Object.freeze([{"id":"masterpiece","name":"Masterpiece Uni Round","family":"JN Masterpiece","group":"Core fonts"},{"id":"pauklay","name":"Myanmar Pauklay","family":"JN Pauklay","group":"Core fonts"},{"id":"sanspro","name":"Myanmar Sans Pro","family":"JN Sans Pro","group":"Core fonts"},{"id":"noto-myanmar","name":"Noto Sans Myanmar","family":"JN Noto Myanmar","group":"Core fonts"},{"id":"padauk","name":"Padauk","family":"JN Padauk","group":"Core fonts"},{"id":"pyidaungsu","name":"Pyidaungsu","family":"JN Pyidaungsu","group":"Core fonts"},{"id":"my-cherryunicode--cherry-unicode","name":"Cherry Unicode","family":"JN CherryUnicode--Cherry_Unicode","group":"Cherry Unicode"},{"id":"my-gantgaw--gantgaw-regular","name":"Gantgaw-Regular","family":"JN Gantgaw--Gantgaw-Regular","group":"Gantgaw"},{"id":"my-jasmineunicode--jasmine-unicode","name":"Jasmine Unicode","family":"JN JasmineUnicode--Jasmine_Unicode","group":"Jasmine Unicode"},{"id":"my-kt-unicode--kt-02","name":"KT 02","family":"JN KT_Unicode--KT_02","group":"KT Unicode"},{"id":"my-kt-unicode--kt-03","name":"KT 03","family":"JN KT_Unicode--KT_03","group":"KT Unicode"},{"id":"my-mon3-anonta--mon3anonta1","name":"MON3Anonta1","family":"JN MON3_Anonta--MON3Anonta1","group":"MON3 Anonta"},{"id":"my-myanmarangoun--myanmarangoun","name":"Myanmar Angoun","family":"JN MyanmarAngoun--MyanmarAngoun","group":"Myanmar Angoun"},{"id":"my-myanmarblack--myanmarblack","name":"Myanmar Black","family":"JN MyanmarBlack--MyanmarBlack","group":"Myanmar Black"},{"id":"my-myanmarcensus--myanmarcensus","name":"myanmarcensus","family":"JN MyanmarCensus--myanmarcensus","group":"Myanmar Census"},{"id":"my-myanmargantgaw--myanmargantgaw","name":"Myanmar Gant Gaw","family":"JN MyanmarGantGaw--MyanmarGantGaw","group":"Myanmar Gant Gaw"},{"id":"my-myanmarkhway--myanmarkhway","name":"Myanmar Khway","family":"JN MyanmarKhway--MyanmarKhway","group":"Myanmar Khway"},{"id":"my-myanmarkuttar--myanmarkuttar","name":"Myanmar Kuttar","family":"JN MyanmarKuttar--MyanmarKuttar","group":"Myanmar Kuttar"},{"id":"my-myanmarnayone--myanmarnayone","name":"Myanmar Nayone","family":"JN MyanmarNayone--MyanmarNayone","group":"Myanmar Nayone"},{"id":"my-myanmarnjaun--myanmarnjaun","name":"Myanmar Njaun","family":"JN MyanmarNjaun--MyanmarNjaun","group":"Myanmar Njaun"},{"id":"my-myanmarpaohone--myanmarpaohone","name":"Myanmar Pa Oh One","family":"JN MyanmarPaOhOne--MyanmarPaOhOne","group":"Myanmar Pa Oh One"},{"id":"my-myanmarpaohrosemary--miui-unicode","name":"MIUI Unicode","family":"JN MyanmarPaOhRosemary--MIUI-Unicode","group":"Myanmar Pa Oh Rosemary"},{"id":"my-myanmarphetsot--myanmarphetsot","name":"Myanmar Phetsot","family":"JN MyanmarPhetsot--MyanmarPhetsot","group":"Myanmar Phetsot"},{"id":"my-myanmarpixel--myanmarpixel","name":"Myanmar Pixel","family":"JN MyanmarPixel--MyanmarPixel","group":"Myanmar Pixel"},{"id":"my-myanmarpixel--myanmarpixelsmooth","name":"Myanmar Pixel Smooth","family":"JN MyanmarPixel--MyanmarPixelSmooth","group":"Myanmar Pixel"},{"id":"my-myanmarponenyet--myanmarponenyet","name":"Myanmar Ponenyet","family":"JN MyanmarPonenyet--MyanmarPonenyet","group":"Myanmar Ponenyet"},{"id":"my-myanmarpunk--myanmar-punk","name":"Myanmar Punk","family":"JN MyanmarPunk--Myanmar_Punk","group":"Myanmar Punk"},{"id":"my-myanmarrosemarry--myanmar-rosemarry","name":"Myanmar Rosemarry","family":"JN MyanmarRosemarry--Myanmar_Rosemarry","group":"Myanmar Rosemarry"},{"id":"my-myanmarsabae--myanmarsabae","name":"Myanmar Sabae","family":"JN MyanmarSabae--MyanmarSabae","group":"Myanmar Sabae"},{"id":"my-myanmarsagar--myanmarsagar","name":"Myanmar Sagar","family":"JN MyanmarSagar--MyanmarSagar","group":"Myanmar Sagar"},{"id":"my-myanmarsquare--myanmarsquare","name":"Myanmar Square","family":"JN MyanmarSquare--MyanmarSquare","group":"Myanmar Square"},{"id":"my-myanmarsquare--myanmarsquarelight","name":"Myanmar Square Light","family":"JN MyanmarSquare--MyanmarSquareLight","group":"Myanmar Square"},{"id":"my-myanmartagu--myanmartagu","name":"Myanmar Tagu","family":"JN MyanmarTagu--MyanmarTagu","group":"Myanmar Tagu"},{"id":"my-myanmartaungyi--myanmartaungyi","name":"Myanmar Taungyi","family":"JN MyanmarTaungyi--MyanmarTaungyi","group":"Myanmar Taungyi"},{"id":"my-myanmartext--mmrtext","name":"mmrtext","family":"JN MyanmarText--mmrtext","group":"Myanmar Text"},{"id":"my-myanmartext--mmrtextb","name":"mmrtextb","family":"JN MyanmarText--mmrtextb","group":"Myanmar Text"},{"id":"my-myanmartextmelano--myanmartextmelano","name":"Myanmar Text Melano","family":"JN MyanmarTextMelano--MyanmarTextMelano","group":"Myanmar Text Melano"},{"id":"my-myanmarthuriya--myanmarthuriya","name":"Myanmar Thuriya","family":"JN MyanmarThuriya--MyanmarThuriya","group":"Myanmar Thuriya"},{"id":"my-myanmarthuriya--myanmarthuriya-volt","name":"Myanmar Thuriya volt","family":"JN MyanmarThuriya--MyanmarThuriya_volt","group":"Myanmar Thuriya"},{"id":"my-myanmaryinmar--myanmaryinmar","name":"Myanmar Yinmar","family":"JN MyanmarYinmar--MyanmarYinmar","group":"Myanmar Yinmar"},{"id":"my-myanmar3--mm3-05-jan-2011","name":"mm3 05-Jan-2011","family":"JN Myanmar3--mm3_05-Jan-2011","group":"Myanmar3"},{"id":"my-myanmar3--mm3-multi-os","name":"mm3-multi-os","family":"JN Myanmar3--mm3-multi-os","group":"Myanmar3"},{"id":"my-myanmar3--mm3h","name":"mm3h","family":"JN Myanmar3--mm3h","group":"Myanmar3"},{"id":"my-myanmar3--mm3sh","name":"mm3sh","family":"JN Myanmar3--mm3sh","group":"Myanmar3"},{"id":"my-myanmar3-paoh--mm3-paoh","name":"MM3 Paoh","family":"JN Myanmar3_PaOh--MM3_Paoh","group":"Myanmar3 Pa Oh"},{"id":"my-namkhon--namkhoneunicode","name":"Nam Khone Unicode","family":"JN Namkhon--NamKhoneUnicode","group":"Namkhon"},{"id":"my-namkhon--namkhon-web-pro","name":"Namkhon Web pro","family":"JN Namkhon--Namkhon_Web_pro","group":"Namkhon"},{"id":"my-namkhon--nk-grand","name":"NK Grand","family":"JN Namkhon--NK-Grand","group":"Namkhon"},{"id":"my-namkhon--nk-ssmart2","name":"NK SSmart2","family":"JN Namkhon--NK_SSmart2","group":"Namkhon"},{"id":"my-namkhon--nk-ssmart3","name":"NK SSmart3","family":"JN Namkhon--NK_SSmart3","group":"Namkhon"},{"id":"my-namkhon--nk-ssmart4","name":"NK SSmart4","family":"JN Namkhon--NK_SSmart4","group":"Namkhon"},{"id":"my-notosansmyanmar--notosansmyanmarui-bold","name":"Noto Sans Myanmar UI-Bold","family":"JN NotoSansMyanmar--NotoSansMyanmarUI-Bold","group":"Noto Sans Myanmar"},{"id":"my-notosansmyanmar--notosansmyanmarui-regular","name":"Noto Sans Myanmar UI-Regular","family":"JN NotoSansMyanmar--NotoSansMyanmarUI-Regular","group":"Noto Sans Myanmar"},{"id":"my-notosansmyanmar--notosansmyanmar-bold","name":"Noto Sans Myanmar-Bold","family":"JN NotoSansMyanmar--NotoSansMyanmar-Bold","group":"Noto Sans Myanmar"},{"id":"my-notosansmyanmar--notosan-myanmar-ui-bold","name":"Notosan Myanmar UI Bold","family":"JN NotoSansMyanmar--Notosan-Myanmar-UI-Bold","group":"Noto Sans Myanmar"},{"id":"my-padauk--padauk-bold","name":"Padauk-bold","family":"JN Padauk--Padauk-bold","group":"Padauk"},{"id":"my-padauk--padauk-book","name":"padauk-book","family":"JN Padauk--padauk-book","group":"Padauk"},{"id":"my-padauk--padauk-bookbold","name":"padauk-bookbold","family":"JN Padauk--padauk-bookbold","group":"Padauk"},{"id":"my-padaukghost--padaukghost---","name":"Padauk GhostтАЛ","family":"JN PadaukGhost--PadaukGhost---","group":"Padauk Ghost"},{"id":"my-padaukgrandpro--padaukgrandpro-v2","name":"Padauk Grand Pro v2","family":"JN PadaukGrandPro--PadaukGrandPro-v2","group":"Padauk Grand Pro"},{"id":"my-padaukkyaungchikote--padauk-kyaungchikote","name":"Padauk Kyaungchikote","family":"JN PadaukKyaungchikote--Padauk-Kyaungchikote","group":"Padauk Kyaungchikote"},{"id":"my-padauksagar--padauksagar","name":"Padauk Sagar","family":"JN PadaukSagar--PadaukSagar","group":"Padauk Sagar"},{"id":"my-padauksgaw--padauksgaw","name":"Padauk Sgaw","family":"JN PadaukSgaw--PadaukSgaw","group":"Padauk Sgaw"},{"id":"my-padauksgaw--padauksgaw-bold","name":"Padauk Sgaw-Bold","family":"JN PadaukSgaw--PadaukSgaw-Bold","group":"Padauk Sgaw"},{"id":"my-padauksgaw--padauksgaw-book","name":"Padauk Sgaw-book","family":"JN PadaukSgaw--PadaukSgaw-book","group":"Padauk Sgaw"},{"id":"my-padauksgaw--padauksgaw-bookbold","name":"Padauk Sgaw-bookbold","family":"JN PadaukSgaw--PadaukSgaw-bookbold","group":"Padauk Sgaw"},{"id":"my-panglong--panglong-2011feb7","name":"Pang Long 2011feb7","family":"JN PangLong--PangLong_2011feb7","group":"Pang Long"},{"id":"my-paohdragonapp--paohdragonapp","name":"Paoh Dragon App","family":"JN PaohDragonApp--PaohDragonApp","group":"Paoh Dragon App"},{"id":"my-parabaik--parabaik-utn11-3","name":"Parabaik UTN11-3","family":"JN Parabaik--Parabaik_UTN11-3","group":"Parabaik"},{"id":"my-parabaik--parabaik20080421","name":"Parabaik20080421","family":"JN Parabaik--Parabaik20080421","group":"Parabaik"},{"id":"my-pyidaungsu--pyidaungsu-1-2","name":"pyidaungsu-1.2","family":"JN Pyidaungsu--pyidaungsu-1-2","group":"Pyidaungsu"},{"id":"my-pyidaungsu--pyidaungsu-1-3","name":"pyidaungsu-1.3","family":"JN Pyidaungsu--pyidaungsu-1-3","group":"Pyidaungsu"},{"id":"my-samsungmyanmar--samsung-myanmar","name":"Samsung Myanmar","family":"JN SamsungMyanmar--Samsung-Myanmar","group":"Samsung Myanmar"},{"id":"my-shanunicode--shan-unicode","name":"Shan Unicode","family":"JN ShanUnicode--Shan-Unicode","group":"Shan Unicode"},{"id":"my-thanlwin--thanlwin","name":"Than Lwin","family":"JN Thanlwin--ThanLwin","group":"Thanlwin"},{"id":"my-tharlon--tharlon","name":"Thar Lon","family":"JN Tharlon--TharLon","group":"Tharlon"},{"id":"my-winuniinnwa--winuniinnwa","name":"Win Uni Innwa","family":"JN WinUniInnwa--WinUniInnwa","group":"Win Uni Innwa"},{"id":"my-yoeyarone--yoeyar-one-bold","name":"Yoe Yar-One Bold","family":"JN YoeYarOne--YoeYar-One-Bold","group":"Yoe Yar One"},{"id":"my-yoeyarone--yoeyar-one-light","name":"Yoe Yar-One Light","family":"JN YoeYarOne--YoeYar-One-Light","group":"Yoe Yar One"},{"id":"my-yoeyarone--yoeyar-one-regular","name":"Yoe Yar-One Regular","family":"JN YoeYarOne--YoeYar-One-Regular","group":"Yoe Yar One"},{"id":"my-yunghkio--yunghkio","name":"Yunghkio","family":"JN Yunghkio--Yunghkio","group":"Yunghkio"}].map(Object.freeze));
 const englishFonts=Object.freeze([{"id":"playfair","name":"Playfair Display","family":"Playfair Display","group":"Elegant serif","google":"Playfair Display","weights":"400;500;600;700"},{"id":"dm-serif","name":"DM Serif Display","family":"DM Serif Display","group":"Elegant serif","google":"DM Serif Display","weights":""},{"id":"cormorant-garamond","name":"Cormorant Garamond","family":"Cormorant Garamond","group":"Elegant serif","google":"Cormorant Garamond","weights":"400;500;600;700"},{"id":"bodoni-moda","name":"Bodoni Moda","family":"Bodoni Moda","group":"Elegant serif","google":"Bodoni Moda","weights":"400;500;600;700"},{"id":"libre-baskerville","name":"Libre Baskerville","family":"Libre Baskerville","group":"Elegant serif","google":"Libre Baskerville","weights":"400;700"},{"id":"lora","name":"Lora","family":"Lora","group":"Elegant serif","google":"Lora","weights":"400;500;600;700"},{"id":"merriweather","name":"Merriweather","family":"Merriweather","group":"Elegant serif","google":"Merriweather","weights":"400;500;600;700"},{"id":"eb-garamond","name":"EB Garamond","family":"EB Garamond","group":"Elegant serif","google":"EB Garamond","weights":"400;500;600;700"},{"id":"crimson-pro","name":"Crimson Pro","family":"Crimson Pro","group":"Elegant serif","google":"Crimson Pro","weights":"400;500;600;700"},{"id":"source-serif-4","name":"Source Serif 4","family":"Source Serif 4","group":"Elegant serif","google":"Source Serif 4","weights":"400;500;600;700"},{"id":"fraunces","name":"Fraunces","family":"Fraunces","group":"Elegant serif","google":"Fraunces","weights":"400;500;600;700"},{"id":"literata","name":"Literata","family":"Literata","group":"Elegant serif","google":"Literata","weights":"400;500;600;700"},{"id":"spectral","name":"Spectral","family":"Spectral","group":"Elegant serif","google":"Spectral","weights":"400;500;600;700"},{"id":"bitter","name":"Bitter","family":"Bitter","group":"Elegant serif","google":"Bitter","weights":"400;500;600;700"},{"id":"vollkorn","name":"Vollkorn","family":"Vollkorn","group":"Elegant serif","google":"Vollkorn","weights":"400;500;600;700"},{"id":"cardo","name":"Cardo","family":"Cardo","group":"Elegant serif","google":"Cardo","weights":"400;700"},{"id":"cinzel","name":"Cinzel","family":"Cinzel","group":"Elegant serif","google":"Cinzel","weights":"400;500;600;700"},{"id":"georgia","name":"Georgia","family":"Georgia","group":"Elegant serif"},{"id":"dm-sans","name":"DM Sans","family":"DM Sans","group":"Modern sans-serif","google":"DM Sans","weights":"400;500;600;700"},{"id":"inter","name":"Inter","family":"Inter","group":"Modern sans-serif","google":"Inter","weights":"400;500;600;700"},{"id":"manrope","name":"Manrope","family":"Manrope","group":"Modern sans-serif","google":"Manrope","weights":"400;500;600;700"},{"id":"plus-jakarta-sans","name":"Plus Jakarta Sans","family":"Plus Jakarta Sans","group":"Modern sans-serif","google":"Plus Jakarta Sans","weights":"400;500;600;700"},{"id":"outfit","name":"Outfit","family":"Outfit","group":"Modern sans-serif","google":"Outfit","weights":"400;500;600;700"},{"id":"urbanist","name":"Urbanist","family":"Urbanist","group":"Modern sans-serif","google":"Urbanist","weights":"400;500;600;700"},{"id":"montserrat","name":"Montserrat","family":"Montserrat","group":"Modern sans-serif","google":"Montserrat","weights":"400;500;600;700"},{"id":"poppins","name":"Poppins","family":"Poppins","group":"Modern sans-serif","google":"Poppins","weights":"400;700"},{"id":"nunito-sans","name":"Nunito Sans","family":"Nunito Sans","group":"Modern sans-serif","google":"Nunito Sans","weights":"400;500;600;700"},{"id":"lato","name":"Lato","family":"Lato","group":"Modern sans-serif","google":"Lato","weights":"400;700"},{"id":"open-sans","name":"Open Sans","family":"Open Sans","group":"Modern sans-serif","google":"Open Sans","weights":"400;500;600;700"},{"id":"roboto","name":"Roboto","family":"Roboto","group":"Modern sans-serif","google":"Roboto","weights":"400;500;600;700"},{"id":"work-sans","name":"Work Sans","family":"Work Sans","group":"Modern sans-serif","google":"Work Sans","weights":"400;500;600;700"},{"id":"source-sans-3","name":"Source Sans 3","family":"Source Sans 3","group":"Modern sans-serif","google":"Source Sans 3","weights":"400;500;600;700"},{"id":"raleway","name":"Raleway","family":"Raleway","group":"Modern sans-serif","google":"Raleway","weights":"400;500;600;700"},{"id":"quicksand","name":"Quicksand","family":"Quicksand","group":"Modern sans-serif","google":"Quicksand","weights":"400;500;600;700"},{"id":"rubik","name":"Rubik","family":"Rubik","group":"Modern sans-serif","google":"Rubik","weights":"400;500;600;700"},{"id":"figtree","name":"Figtree","family":"Figtree","group":"Modern sans-serif","google":"Figtree","weights":"400;500;600;700"},{"id":"jost","name":"Jost","family":"Jost","group":"Modern sans-serif","google":"Jost","weights":"400;500;600;700"},{"id":"sora","name":"Sora","family":"Sora","group":"Modern sans-serif","google":"Sora","weights":"400;500;600;700"},{"id":"josefin-sans","name":"Josefin Sans","family":"Josefin Sans","group":"Modern sans-serif","google":"Josefin Sans","weights":"400;500;600;700"},{"id":"system","name":"System Sans","family":"Arial","group":"Modern sans-serif"},{"id":"abril-fatface","name":"Abril Fatface","family":"Abril Fatface","group":"Decorative / display","google":"Abril Fatface","weights":""},{"id":"bebas-neue","name":"Bebas Neue","family":"Bebas Neue","group":"Decorative / display","google":"Bebas Neue","weights":""},{"id":"marcellus","name":"Marcellus","family":"Marcellus","group":"Decorative / display","google":"Marcellus","weights":""},{"id":"prata","name":"Prata","family":"Prata","group":"Decorative / display","google":"Prata","weights":""},{"id":"italiana","name":"Italiana","family":"Italiana","group":"Decorative / display","google":"Italiana","weights":""},{"id":"yeseva-one","name":"Yeseva One","family":"Yeseva One","group":"Decorative / display","google":"Yeseva One","weights":""},{"id":"caveat","name":"Caveat","family":"Caveat","group":"Decorative / display","google":"Caveat","weights":"400;500;600;700"},{"id":"dancing-script","name":"Dancing Script","family":"Dancing Script","group":"Decorative / display","google":"Dancing Script","weights":"400;500;600;700"},{"id":"great-vibes","name":"Great Vibes","family":"Great Vibes","group":"Decorative / display","google":"Great Vibes","weights":""},{"id":"sacramento","name":"Sacramento","family":"Sacramento","group":"Decorative / display","google":"Sacramento","weights":""}].map(Object.freeze));
 const fontStack=(en,my)=>'"'+(myanmarFonts.find(f=>f.id===my)||myanmarFonts.find(f=>f.id==="pauklay")).family+'", "'+(englishFonts.find(f=>f.id===en)||englishFonts[0]).family+'", "JN Pauklay", "JN Noto Myanmar", sans-serif';
 const headingChoices=englishFonts,bodyChoices=englishFonts;
 // Load only the chosen English fonts, rather than every item in the catalog.
 const requestedFonts=new Set();
 function ensureEnglishFont(id){
  const font=englishFonts.find(f=>f.id===id);
  if(!font?.google||requestedFonts.has(id)||typeof document==="undefined")return;
  if(["playfair","dm-serif","dm-sans","inter"].includes(id))return; // Already loaded on both pages.
  requestedFonts.add(id);
  const link=document.createElement("link");link.rel="stylesheet";
  link.href="https://fonts.googleapis.com/css2?family="+encodeURIComponent(font.google).replace(/%20/g,"+")+(font.weights?":wght@"+font.weights:"")+"&display=swap";
  link.addEventListener("error",()=>{requestedFonts.delete(id);link.remove()},{once:true});
  document.head.append(link);
 }
 function normalizeTypography(input){
  const d={...typeDefaults};if(!input)return d;
  for(const k of ["myanmarHeading","myanmarBody"])if(myanmarFonts.some(f=>f.id===input[k]))d[k]=input[k];
  for(const [k,list] of [["englishHeading",headingChoices],["englishBody",bodyChoices]])if(list.some(f=>f.id===input[k]))d[k]=input[k];
  for(const k of ["headingScale","bodyScale","detailScale"])if(Number.isInteger(input[k])&&input[k]>=85&&input[k]<=125)d[k]=input[k];
  return d;
 }
 function applyTypography(input,target=document.documentElement){
  const d=normalizeTypography(input);
  ensureEnglishFont(d.englishHeading);ensureEnglishFont(d.englishBody);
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
