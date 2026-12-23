import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../../app.js",import.meta.url),"utf8");
const start=source.indexOf("function reconcileMemoryCards(");
const end=source.indexOf("async function loadApprovedMemories(",start);
assert.ok(start>=0&&end>start);

function fixture(){
 let identity="user1:family1:adult";
 let created=0;
 const host={
  children:[],
  insertBefore(node,at){
   this.children=this.children.filter(n=>n!==node);
   const index=at?this.children.indexOf(at):-1;
   this.children.splice(index<0?this.children.length:index,0,node);
   node.parentNode=this;
  }
 };

 function create(item){
  created++;
  return {
   dataset:{mediaId:item.id},
   hasAttribute(name){
    if(!name.startsWith("data-"))return false;
    const key=name.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
    return Object.prototype.hasOwnProperty.call(this.dataset,key);
   },
   _memoryItem:item,
   _memoryIdentity:identity,
   parentNode:null,
   remove(){
    host.children=host.children.filter(n=>n!==this);
    this.parentNode=null;
   },
   replaceWith(node){
    host.children[host.children.indexOf(this)]=node;
    node.parentNode=host;
    this.parentNode=null;
   }
  };
 }

 const reconcile=vm.runInNewContext(
  source.slice(start,end)+"\nreconcileMemoryCards",
  {
   hubIdentity:()=>identity,
   createMemoryMediaCard:create,
   matchMedia:()=>({matches:true})
  }
 );

 return {
  host,
  render:(items,silent=false)=>reconcile(host,items,[],{silent}),
  switchIdentity:value=>{identity=value},
  count:()=>created
 };
}

const photo=(id="m1")=>({id,caption:"Photo",contentUrl:"/media/"+id});

test("normal refresh reuses unchanged card",()=>{
 const f=fixture();
 f.render([photo()]);
 const original=f.host.children[0];
 f.render([photo()]);
 assert.equal(f.host.children[0],original);
 assert.equal(f.count(),1);
});

test("new photo creates only one additional card",()=>{
 const f=fixture();
 f.render([photo()]);
 f.render([photo(),photo("m2")]);
 assert.equal(f.count(),2);
 assert.equal(f.host.children.length,2);
});

test("deleted photo is removed",()=>{
 const f=fixture();
 f.render([photo(),photo("m2")]);
 f.render([photo()]);
 assert.equal(f.host.children.length,1);
 assert.equal(f.count(),2);
});

for(const field of ["caption","contentUrl","creatorId"]){
 test("changed "+field+" rebuilds affected card",()=>{
  const f=fixture();
  f.render([photo()]);
  const original=f.host.children[0];
  f.render([{...photo(),[field]:"changed"}]);
  assert.notEqual(f.host.children[0],original);
  assert.equal(f.host.children.length,1);
 });
}

for(const identity of [
 "user2:family1:adult",
 "user1:family2:adult",
 "user1:family1:guest"
]){
 test("identity change rebuilds card: "+identity,()=>{
  const f=fixture();
  f.render([photo()]);
  const original=f.host.children[0];
  f.switchIdentity(identity);
  f.render([photo()],true);
  assert.notEqual(f.host.children[0],original);
 });
}

test("reordering preserves existing cards",()=>{
 const f=fixture();
 f.render([photo(),photo("m2")]);
 f.render([photo("m2"),photo()]);
 assert.equal(f.host.children[0].dataset.mediaId,"m2");
 assert.equal(f.count(),2);
});


test("legacy reconciliation preserves Photo V2 cards",()=>{
 const f=fixture();
 f.render([photo()]);
 const v2={
  dataset:{jnV2Card:""},
  hasAttribute(name){return name==="data-jn-v2-card";},
  remove(){assert.fail("Photo V2 card must not be removed");}
 };
 f.host.insertBefore(v2,null);
 f.render([photo()]);
 assert.ok(f.host.children.includes(v2));
 f.render([]);
 assert.equal(f.host.children.length,1);
 assert.equal(f.host.children[0],v2);
});
