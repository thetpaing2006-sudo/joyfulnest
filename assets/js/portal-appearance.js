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
   .then(data=>apply(data.darkPalette))
   .catch(()=>null).finally(()=>{pending=null});
  return pending;
 }
 global.JoyfulnestAppearance=Object.freeze({presets,get,apply,refresh});
})(window);
