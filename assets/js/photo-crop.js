(function(){
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
 const tr=(en,my)=>document.documentElement.lang==="my"?my:en;
 function fromUrl(url){try{const m=new URL(url,location.href).hash.match(/^#crop=([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/);return m?{x:+m[1],y:+m[2],zoom:+m[3],ratio:+m[4]}:null}catch{return null}}
 function image(img,crop){if(!crop)return;img.style.setProperty("object-position",crop.x+"% "+crop.y+"%","important");img.style.setProperty("transform-origin",crop.x+"% "+crop.y+"%");img.style.setProperty("transform","scale("+crop.zoom+")","important");}
 const observers=new WeakMap();
 function background(el,crop){
  observers.get(el)?.disconnect();observers.delete(el);
  const update=()=>{const wide=crop&&el.clientWidth/el.clientHeight<crop.ratio;el.style.setProperty("--photo-crop-size",crop?(wide?"auto "+crop.zoom*100+"%":crop.zoom*100+"% auto"):"cover");el.style.setProperty("--photo-crop-position",crop?crop.x+"% "+crop.y+"%":"center")};
  update();if(crop){const o=new ResizeObserver(update);o.observe(el);observers.set(el,o)}
 }
 function edit(url,{round=false,ratio=1,initial=null}={}){
  return new Promise(resolve=>{
   const dialog=document.createElement("dialog");dialog.className="jn-crop-dialog";
   const title=document.createElement("h3");title.textContent=tr("Adjust photo","ဓာတ်ပုံ နေရာချရန်");
   const help=document.createElement("p");help.textContent=tr("Drag to position the image and adjust zoom.","ပုံကို ဆွဲ၍ နေရာချပြီး Zoom ချိန်ပါ။");
   const frame=document.createElement("div");frame.className="jn-crop-frame";frame.style.aspectRatio=String(ratio);if(round)frame.classList.add("round");
   const img=document.createElement("img");img.alt="";img.draggable=false;frame.append(img);
   const state={x:initial?.x??50,y:initial?.y??50,zoom:initial?.zoom??1,ratio:1};
   const controls=document.createElement("div");controls.className="jn-crop-controls";
   const sliders={};for(const [key,label,min,max,step] of [["zoom","Zoom",1,3,.01],["x",tr("Horizontal","အလျားလိုက်"),0,100,1],["y",tr("Vertical","ဒေါင်လိုက်"),0,100,1]]){const l=document.createElement("label");l.textContent=label;const s=document.createElement("input");s.type="range";s.min=min;s.max=max;s.step=step;s.value=state[key];s.oninput=()=>{state[key]=+s.value;render()};sliders[key]=s;l.append(s);controls.append(l)}
   function render(){image(img,state);for(const k in sliders)sliders[k].value=state[k]}
   let drag=null;frame.onpointerdown=e=>{if(!img.naturalWidth)return;drag={x:e.clientX,y:e.clientY,startX:state.x,startY:state.y};frame.setPointerCapture(e.pointerId)};frame.onpointermove=e=>{if(!drag)return;const w=frame.clientWidth,h=frame.clientHeight,iw=Math.max(w,h*state.ratio)*state.zoom,ih=Math.max(h,w/state.ratio)*state.zoom;state.x=clamp(drag.startX-(e.clientX-drag.x)*100/Math.max(1,iw-w),0,100);state.y=clamp(drag.startY-(e.clientY-drag.y)*100/Math.max(1,ih-h),0,100);render()};frame.onpointerup=frame.onpointercancel=()=>drag=null;
   const actions=document.createElement("div");actions.className="jn-crop-actions";
   function button(label,fn){const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;actions.append(b);return b}
   button(tr("Cancel","မလုပ်တော့ပါ"),()=>dialog.close());button(tr("Reset","ပြန်စရန်"),()=>{Object.assign(state,{x:50,y:50,zoom:1});render()});let result=null;const save=button(tr("Apply","အသုံးပြုမည်"),()=>{result={...state};dialog.close()});save.disabled=true;
   img.onload=()=>{state.ratio=img.naturalWidth/img.naturalHeight;save.disabled=false;render()};img.onerror=()=>{help.textContent=tr("Photo could not be loaded.","ပုံဖွင့်၍ မရပါ။")};img.src=url;
   dialog.append(title,help,frame,controls,actions);dialog.addEventListener("close",()=>{dialog.remove();resolve(result)},{once:true});document.body.append(dialog);dialog.showModal();
  })
 }
 window.JoyfulnestCrop={edit,image,background,fromUrl};
})();
