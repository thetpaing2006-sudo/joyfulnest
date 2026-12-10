/**
 * Ten original, print-safe cover compositions for Joyfulnest Memory Books.
 * Inspired by common editorial, framed, botanical, postcard, scrapbook and
 * colour-block photo-book directions; no third-party artwork is copied.
 * Coordinates use the fixed 432 × 576 pt page and top-origin text boxes.
 */
const TEMPLATES = Object.freeze([
  {id:"heritage-frame",name:"Heritage Frame",theme:"heirloom",decoration:"double-frame",title:{x:54,top:82,width:324,height:64},photoBox:{x:76,top:166,width:280,height:210},date:{x:54,top:398,width:324,height:22},notes:{x:58,top:432,width:316,height:78}},
  {id:"gallery-mat",name:"Gallery Mat",theme:"editorial",decoration:"gallery",title:{x:48,top:70,width:336,height:64},photoBox:{x:48,top:154,width:336,height:226},date:{x:48,top:402,width:336,height:22},notes:{x:58,top:434,width:316,height:76}},
  {id:"modern-column",name:"Modern Column",theme:"editorial",decoration:"side-band",title:{x:48,top:82,width:220,height:70},photoBox:{x:74,top:180,width:284,height:190},date:{x:48,top:400,width:336,height:22},notes:{x:48,top:434,width:330,height:76}},
  {id:"botanical-arch",name:"Botanical Arch",theme:"botanical",decoration:"botanical",title:{x:48,top:76,width:336,height:66},photoBox:{x:64,top:164,width:304,height:218},date:{x:48,top:404,width:336,height:22},notes:{x:56,top:436,width:320,height:74}},
  {id:"polaroid-keepsake",name:"Polaroid Keepsake",theme:"scrapbook",decoration:"polaroid",title:{x:48,top:84,width:336,height:58},photoBox:{x:100,top:156,width:232,height:228},date:{x:48,top:402,width:336,height:22},notes:{x:60,top:436,width:312,height:74}},
  {id:"colour-block",name:"Colour Block",theme:"scrapbook",decoration:"colour-block",title:{x:48,top:78,width:336,height:64},photoBox:{x:48,top:160,width:336,height:210},date:{x:48,top:394,width:336,height:22},notes:{x:56,top:426,width:320,height:82}},
  {id:"postcard-story",name:"Postcard Story",theme:"heirloom",decoration:"postcard",title:{x:54,top:74,width:324,height:64},photoBox:{x:58,top:158,width:316,height:220},date:{x:48,top:404,width:336,height:22},notes:{x:58,top:436,width:316,height:74}},
  {id:"linen-stitch",name:"Linen Stitch",theme:"linen",decoration:"linen-stitch",title:{x:48,top:82,width:336,height:64},photoBox:{x:84,top:168,width:264,height:206},date:{x:48,top:398,width:336,height:22},notes:{x:58,top:432,width:316,height:78}},
  {id:"midnight-gallery",name:"Midnight Gallery",theme:"editorial",decoration:"midnight",title:{x:48,top:76,width:336,height:68},photoBox:{x:68,top:162,width:296,height:224},date:{x:48,top:408,width:336,height:22},notes:{x:56,top:440,width:320,height:70}},
  {id:"memory-window",name:"Memory Window",theme:"botanical",decoration:"window",title:{x:48,top:88,width:336,height:62},photoBox:{x:104,top:170,width:224,height:196},date:{x:48,top:394,width:336,height:22},notes:{x:56,top:426,width:320,height:82}}
]);
const BY_ID = new Map(TEMPLATES.map(item => [item.id,item]));
function hash(value) {
  let result=2166136261;
  for(const character of String(value)){result^=character.charCodeAt(0);result=Math.imul(result,16777619);}
  return result>>>0;
}
function cloneTemplate(item) {
  return Object.freeze({...item,title:Object.freeze({...item.title}),photoBox:Object.freeze({...item.photoBox}),date:Object.freeze({...item.date}),notes:Object.freeze({...item.notes})});
}
export const MEMORY_BOOK_COVER_TEMPLATES = Object.freeze(TEMPLATES.map(cloneTemplate));
export function getMemoryBookCoverTemplate(id) {
  return cloneTemplate(BY_ID.get(String(id||""))||TEMPLATES[0]);
}
export function chooseMemoryBookCoverTemplate(seed="joyfulnest") {
  return cloneTemplate(TEMPLATES[hash(seed)%TEMPLATES.length]);
}
