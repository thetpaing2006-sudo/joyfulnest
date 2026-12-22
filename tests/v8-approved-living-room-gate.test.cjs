const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const root=path.resolve(__dirname,"..");
const source=fs.readFileSync(path.join(root,"assets/js/v8-approved-living-room.js"),"utf8");
test("Living Room shell pilot never accesses DOM on production or a non-opted-in local URL",()=>{
 for(const href of ["https://joyfulnest.life/?jnv8=2&jnliving=1","http://127.0.0.1/?jnv8=2","http://127.0.0.1/?jnv8=1&jnliving=1","https://example.com/?jnv8=2&jnliving=1"]){
  const document=new Proxy({}, {get(){throw Error("Inactive pilot touched DOM")}});
  assert.doesNotThrow(()=>vm.runInNewContext(source,{location:{href},URL,document}));
 }
});
test("Living Room shell fails open when native route DOM is absent",()=>{
 const document={getElementById:()=>null};
 assert.doesNotThrow(()=>vm.runInNewContext(source,{location:{href:"http://127.0.0.1/?jnv8=2&jnliving=1"},URL,document}));
});
test("Approved navigation and editorial layout CSS remains exactly archived",()=>{
 const known=JSON.parse(fs.readFileSync(path.join(__dirname,"v8-approved-living-room-source-hashes.json"),"utf8"));
 for(const [file,hash] of Object.entries(known)){
  assert.equal(crypto.createHash("sha256").update(fs.readFileSync(path.join(root,"assets/v8/approved",file))).digest("hex"),hash,file);
 }
});
