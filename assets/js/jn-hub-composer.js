/* JN-UI-004DE-R13: Living Room Composer Media Attachment + Save to Memory Toggle
 * + Real Album List + Inline Create New Album.
 * Zero backend changes, zero mock data, zero auth bypass.
 * Coexists cleanly with window.JNHubPhotos when production Photo V2 / device staging is enabled. */
(()=>{'use strict';
const MAX_FILES=9;
const isMM=()=>/^my/i.test(document.documentElement.lang);
const T=(en,my)=>isMM()?my:en;

const state={
  files:[], // { id, file, url }
  saveToMemory:false,
  albums:[],
  albumsLoaded:false,
  albumsLoading:false,
  selectedAlbum:'',
  creatingAlbum:false,
  mounted:false
};

let root,fileInput,addBtn,addLabel,grid,toggleWrap,toggleInput,toggleTitle,toggleHint,albumPanel,albumSelect,newAlbumBtn,createRow,newAlbumInput,createBtn,createStatus;

function el(tag,cls,text){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
}

function productionPickerActive(){
  const prodHost=document.querySelector('#hubComposeEditor .jn8-photo-composer');
  return !!(prodHost&&!prodHost.hidden);
}

function syncLabels(){
  if(!root)return;
  addLabel.textContent=state.files.length?T('Add more photos','ပုံထပ်ထည့်ရန်'):T('Add photo','ဓာတ်ပုံထည့်ရန်');
  toggleTitle.textContent=T('Save to Memory','အမှတ်တရများသို့ သိမ်းရန်');
  toggleHint.textContent=T('Keep a copy in a family album','မိသားစု အယ်လ်ဘမ်ထဲတွင်လည်း သိမ်းထားမည်');
  newAlbumBtn.textContent=state.creatingAlbum?T('Cancel','ပယ်ဖျက်'):T('+ New album','+ အယ်လ်ဘမ်အသစ်');
  newAlbumInput.placeholder=T('New album name…','အယ်လ်ဘမ်အမည်အသစ်…');
  createBtn.textContent=T('Create','ဖန်တီးမည်');
  const placeholderOpt=albumSelect.querySelector('option[value=""]');
  if(placeholderOpt){
    placeholderOpt.textContent=state.albumsLoading
      ?T('Loading albums…','ခေါ်နေသည်…')
      :state.albums.length
        ?T('Choose an album…','အယ်လ်ဘမ် ရွေးပါ…')
        :T('No albums yet','အယ်လ်ဘမ် မရှိသေးပါ');
  }
}

function notifyChange(){
  if(typeof window.updateHubPostButton==='function')window.updateHubPostButton();
}

function syncVisibility(){
  if(!root)return;
  const next=productionPickerActive();
  if(root.hidden!==next)root.hidden=next;
}

function renderPreviews(){
  if(!root)return;
  syncVisibility();
  grid.replaceChildren();
  grid.hidden=!state.files.length;
  state.files.forEach((item,idx)=>{
    const tile=el('div','jn-hc-thumb');
    const img=el('img');
    img.src=item.url;
    img.alt=item.file.name||'';
    const rm=el('button','jn-hc-remove','×');
    rm.type='button';
    rm.setAttribute('aria-label',T('Remove photo','ပုံဖယ်ရန်'));
    rm.addEventListener('click',()=>{
      URL.revokeObjectURL(item.url);
      state.files.splice(idx,1);
      if(!state.files.length){
        state.saveToMemory=false;
        toggleInput.checked=false;
        albumPanel.hidden=true;
        state.creatingAlbum=false;
        createRow.hidden=true;
      }
      renderPreviews();
      notifyChange();
    });
    tile.append(img,rm);
    grid.append(tile);
  });
  if(state.files.length>0&&state.files.length<MAX_FILES){
    const more=el('button','jn-hc-more','+');
    more.type='button';
    more.setAttribute('aria-label',T('Add more photos','ပုံထပ်ထည့်ရန်'));
    more.addEventListener('click',()=>fileInput.click());
    grid.append(more);
  }
  toggleWrap.hidden=!state.files.length;
  albumPanel.hidden=!(state.files.length&&state.saveToMemory);
  syncLabels();
}

function renderAlbumOptions(){
  const prev=state.selectedAlbum||albumSelect.value;
  albumSelect.replaceChildren();
  const emptyOpt=el('option','');
  emptyOpt.value='';
  albumSelect.append(emptyOpt);
  for(const a of state.albums){
    const opt=el('option','',a.name);
    opt.value=a.name;
    albumSelect.append(opt);
  }
  if(prev&&state.albums.some(a=>a.name===prev)){
    albumSelect.value=prev;
    state.selectedAlbum=prev;
  }else if(state.albums.length===1){
    albumSelect.value=state.albums[0].name;
    state.selectedAlbum=state.albums[0].name;
  }else{
    albumSelect.value='';
    state.selectedAlbum='';
  }
  syncLabels();
}

async function loadAlbums(force=false){
  if(state.albumsLoading)return;
  if(state.albumsLoaded&&!force)return;
  state.albumsLoading=true;
  createStatus.textContent='';
  renderAlbumOptions();
  try{
    const res=await fetch('/api/memory-albums',{credentials:'same-origin',cache:'no-store'});
    if(!res.ok)throw Error(T('Could not load albums.','အယ်လ်ဘမ်များ ခေါ်၍မရပါ။'));
    const data=await res.json().catch(()=>({}));
    state.albums=Array.isArray(data.albums)?data.albums:[];
    state.albumsLoaded=true;
  }catch(err){
    createStatus.textContent=err.message||T('Could not load albums.','အယ်လ်ဘမ်များ ခေါ်၍မရပါ။');
  }finally{
    state.albumsLoading=false;
    renderAlbumOptions();
  }
}

async function createInlineAlbum(){
  const name=newAlbumInput.value.trim();
  if(name.length<2){
    createStatus.textContent=T('Album name must be at least 2 characters.','အယ်လ်ဘမ်အမည် အနည်းဆုံး စာလုံး ၂ လုံး ထည့်ပါ။');
    newAlbumInput.focus();
    return null;
  }
  createBtn.disabled=true;
  createStatus.textContent=T('Creating album…','အယ်လ်ဘမ် ဖန်တီးနေသည်…');
  try{
    const res=await fetch('/api/memory-albums',{
      method:'POST',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name})
    });
    const data=await res.json().catch(()=>({}));
    if(res.status===409&&data.code==='ALBUM_EXISTS'&&data.existingAlbum?.name){
      state.selectedAlbum=data.existingAlbum.name;
      await loadAlbums(true);
      state.creatingAlbum=false;
      createRow.hidden=true;
      newAlbumInput.value='';
      createStatus.textContent=T('Selected existing album.','ရှိပြီးသား အယ်လ်ဘမ်ကို ရွေးပေးထားပါသည်။');
      syncLabels();
      return state.selectedAlbum;
    }
    if(!res.ok)throw Error(data.error||T('Could not create album.','အယ်လ်ဘမ် ဖန်တီး၍မရပါ။'));
    const createdName=data.album?.name||name;
    state.selectedAlbum=createdName;
    await loadAlbums(true);
    if(!state.albums.some(a=>a.name===createdName)){
      state.albums.unshift({id:data.album?.id||'',name:createdName});
      renderAlbumOptions();
    }
    albumSelect.value=createdName;
    state.creatingAlbum=false;
    createRow.hidden=true;
    newAlbumInput.value='';
    createStatus.textContent=T('Album created.','အယ်လ်ဘမ် ဖန်တီးပြီးပါပြီ။');
    syncLabels();
    return createdName;
  }catch(err){
    createStatus.textContent=err.message||T('Could not create album.','အယ်လ်ဘမ် ဖန်တီး၍မရပါ။');
    return null;
  }finally{
    createBtn.disabled=false;
  }
}

function addFiles(fileList){
  const incoming=Array.from(fileList||[]).filter(f=>/^image\//i.test(f.type)||/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name||''));
  const room=MAX_FILES-state.files.length;
  for(const file of incoming.slice(0,Math.max(0,room))){
    state.files.push({id:crypto.randomUUID?.()||String(Date.now()+Math.random()),file,url:URL.createObjectURL(file)});
  }
  fileInput.value='';
  renderPreviews();
  notifyChange();
}

function clear(){
  for(const item of state.files)URL.revokeObjectURL(item.url);
  state.files=[];
  state.saveToMemory=false;
  state.creatingAlbum=false;
  if(toggleInput)toggleInput.checked=false;
  if(createRow)createRow.hidden=true;
  if(createStatus)createStatus.textContent='';
  if(newAlbumInput)newAlbumInput.value='';
  renderPreviews();
  notifyChange();
}

function mount(){
  if(state.mounted)return;
  const editor=document.getElementById('hubComposeEditor');
  const draft=document.getElementById('hubPostDraft');
  if(!editor||!draft)return;
  state.mounted=true;

  root=el('div','jn-hub-composer-media');
  const toolbar=el('div','jn-hc-toolbar');
  fileInput=el('input');
  fileInput.type='file';
  fileInput.multiple=true;
  fileInput.accept='image/*';
  fileInput.hidden=true;
  addBtn=el('button','jn-hc-add-btn');
  addBtn.type='button';
  addBtn.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="9" cy="9.5" r="1.3"/></svg>';
  addLabel=el('span','');
  addBtn.append(addLabel);
  addBtn.addEventListener('click',()=>fileInput.click());
  fileInput.addEventListener('change',()=>addFiles(fileInput.files));
  toolbar.append(addBtn,fileInput);

  grid=el('div','jn-hc-grid');
  grid.hidden=true;

  toggleWrap=el('label','jn-hc-memory-toggle');
  toggleWrap.hidden=true;
  const toggleCopy=el('div','jn-hc-toggle-copy');
  toggleTitle=el('strong','');
  toggleHint=el('small','');
  toggleCopy.append(toggleTitle,toggleHint);
  const switchShell=el('span','jn-hc-switch');
  toggleInput=el('input');
  toggleInput.type='checkbox';
  const switchTrack=el('span','jn-hc-switch-track');
  switchShell.append(toggleInput,switchTrack);
  toggleWrap.append(toggleCopy,switchShell);

  albumPanel=el('div','jn-hc-album-panel');
  albumPanel.hidden=true;
  const albumRow=el('div','jn-hc-album-row');
  albumSelect=el('select','jn-hc-album-select');
  albumSelect.setAttribute('aria-label','Choose memory album');
  albumSelect.addEventListener('change',()=>{state.selectedAlbum=albumSelect.value;});
  newAlbumBtn=el('button','jn-hc-new-album-btn');
  newAlbumBtn.type='button';
  newAlbumBtn.addEventListener('click',()=>{
    state.creatingAlbum=!state.creatingAlbum;
    createRow.hidden=!state.creatingAlbum;
    createStatus.textContent='';
    syncLabels();
    if(state.creatingAlbum)newAlbumInput.focus();
  });
  albumRow.append(albumSelect,newAlbumBtn);

  createRow=el('div','jn-hc-create-row');
  createRow.hidden=true;
  newAlbumInput=el('input','jn-hc-new-album-input');
  newAlbumInput.type='text';
  newAlbumInput.maxLength=80;
  createBtn=el('button','jn-hc-create-btn');
  createBtn.type='button';
  createBtn.addEventListener('click',()=>{void createInlineAlbum();});
  newAlbumInput.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();void createInlineAlbum();}
  });
  createRow.append(newAlbumInput,createBtn);

  createStatus=el('small','jn-hc-status');
  createStatus.setAttribute('role','status');

  albumPanel.append(albumRow,createRow,createStatus);

  toggleInput.addEventListener('change',()=>{
    state.saveToMemory=toggleInput.checked;
    albumPanel.hidden=!(state.files.length&&state.saveToMemory);
    if(state.saveToMemory)void loadAlbums(false);
    syncLabels();
  });

  root.append(toolbar,grid,toggleWrap,albumPanel);
  draft.after(root);

  new MutationObserver(()=>syncLabels()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  const obs=new MutationObserver(records=>{
    if(records.every(r=>r.target===root||root.contains(r.target)))return;
    syncVisibility();
  });
  obs.observe(editor,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  for(const evName of ['jn-session-change','jn-session-expired','pagehide']){
    window.addEventListener(evName,()=>{
      if(state.files.length||state.saveToMemory||state.creatingAlbum)clear();
    });
  }

  // Ensure helper labels stay crisp and hide obsolete "future connection" note.
  const note=editor.querySelector('.hub-compose-editor-actions>span');
  if(note)note.hidden=true;

  renderPreviews();
}

window.JNComposerMedia={
  has:()=>!productionPickerActive()&&state.files.length>0,
  isSavingToMemory:()=>state.saveToMemory,
  getFiles:()=>state.files.map(x=>x.file),
  getSelectedAlbum:()=>state.selectedAlbum||albumSelect?.value||'',
  ensureAlbumForPublish:async()=>{
    if(state.creatingAlbum&&newAlbumInput?.value.trim())return await createInlineAlbum();
    return state.selectedAlbum||albumSelect?.value||'';
  },
  clear,
  refresh:()=>{
    mount();
    renderPreviews();
    if(state.saveToMemory)void loadAlbums(false);
  }
};

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
else mount();
})();
