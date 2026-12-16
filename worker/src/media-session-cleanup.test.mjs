
import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(
 new URL("../../app.js",import.meta.url),"utf8"
);

const start=source.indexOf(
 "function clearMemoryRenderSession(){"
);
const end=source.indexOf("\n}",start)+2;

assert.ok(start>=0&&end>start);

function setup(){
 const ids=[
  "approvedMemoryGallery",
  "memoryAlbumsGallery",
  "memoryVideosGallery",
  "memoryAlbumPhotoGrid",
  "onThisDayGrid",
  "memorySearchGrid"
 ];

 const nodes=new Map();

 for(const id of ids){
  nodes.set(id,{
   children:[{id:"private-photo"}],
   _memoryRenderIdentity:"old-family",
   _memoryAlbums:[1],
   _memoryGroups:{private:1},
   _memoryItemsById:{private:1},
   dataset:{loadToken:"5"},
   classList:{remove(){}},
   removeAttribute(){},
   replaceChildren(){this.children=[]}
  });
 }

 nodes.set("manusAlbumSearch",{value:"private"});
 nodes.set("memorySearchResults",{hidden:false});
 nodes.set("memorySearchCount",{textContent:"5"});
 nodes.set("memorySearchEmpty",{hidden:false});

 const context={
  albumCollectionLoadVersion:10,
  familyHomeLoad:20,
  homePhotoIdentity:"old-family",
  activeMemoryAlbumId:"old-album",
  activeMemoryAlbum:{id:"old-album"},
  activeMemoryAlbumItems:[1],
  document:{
   getElementById:id=>nodes.get(id),
   querySelectorAll:()=>[]
  }
 };

 vm.runInNewContext(
  source.slice(start,end)+
  "\nclearMemoryRenderSession();",context
 );

 return {nodes,context,ids};
}

test("session cleanup removes private media cards",()=>{
 const f=setup();
 for(const id of f.ids)
  assert.equal(f.nodes.get(id).children.length,0);
});

test("session cleanup removes media references",()=>{
 const f=setup();
 for(const id of f.ids){
  const n=f.nodes.get(id);
  for(const key of [
   "_memoryRenderIdentity","_memoryAlbums",
   "_memoryGroups","_memoryItemsById"
  ])assert.equal(n[key],undefined);
 }
});

test("session cleanup invalidates gallery render tokens",()=>{
 const f=setup();
 for(const id of f.ids)
  assert.equal(f.nodes.get(id).dataset.loadToken,"6");
});

test("session cleanup invalidates pending home and album loads",()=>{
 const {context:c}=setup();
 assert.equal(c.familyHomeLoad,21);
 assert.equal(c.albumCollectionLoadVersion,11);
 assert.equal(c.homePhotoIdentity,"");
});

test("session cleanup clears active album state",()=>{
 const {context:c}=setup();
 assert.equal(c.activeMemoryAlbumId,null);
 assert.equal(c.activeMemoryAlbum,null);
 assert.equal(c.activeMemoryAlbumItems.length,0);
});

test("session cleanup clears private search state",()=>{
 const {nodes:n}=setup();
 assert.equal(n.get("manusAlbumSearch").value,"");
 assert.equal(n.get("memorySearchResults").hidden,true);
 assert.equal(n.get("memorySearchCount").textContent,"");
 assert.equal(n.get("memorySearchEmpty").hidden,true);
});


test("session cleanup removes old home photos",()=>{
 let removed=0;
 const context={
  albumCollectionLoadVersion:0,
  familyHomeLoad:0,
  homePhotoIdentity:"old-family",
  activeMemoryAlbumId:null,
  activeMemoryAlbum:null,
  activeMemoryAlbumItems:[],
  document:{
   getElementById:id=>id==="familyHomeFeatureArt"?{
    querySelectorAll:()=>[
     {remove(){removed++}},
     {remove(){removed++}}
    ]
   }:null,
   querySelectorAll:()=>[]
  }
 };
 vm.runInNewContext(
  source.slice(start,end)+
  "\nclearMemoryRenderSession();",context
 );
 assert.equal(removed,2);
 assert.equal(context.homePhotoIdentity,"");
});

test("hidden browser preserves pending live refresh",()=>{
 const a=source.indexOf(
  "function refreshVisibleHubInteractions(){"
 );
 const b=source.indexOf("\n}",a)+2;
 assert.ok(a>=0&&b>a);
 const panels=[{dataset:{}},{dataset:{}}];
 vm.runInNewContext(
  source.slice(a,b)+
  "\nrefreshVisibleHubInteractions();",{
   window:{currentJoyfulnestUser:{id:"u1"}},
   document:{
    hidden:true,
    querySelectorAll:()=>panels
   }
  }
 );
 for(const panel of panels)
  assert.equal(panel.dataset.refreshPending,"true");
});
