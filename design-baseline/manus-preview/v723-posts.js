(() => {
 const feed=document.querySelector('#feed'), home=document.querySelector('.home-shell'), lang=document.querySelector('#jn-language-toggle');
 if(!feed||!home)return;
 const active=()=>home.classList.contains('jn-v7-feed-view'), t=(en,mm)=>lang?.dataset.current==='my'?mm:en;
 const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
 const button=(fn)=>{const b=make('button','quiet-button');b.type='button';b.onclick=fn;return b;};
 const states=new WeakMap();
 function enhance(card){
 if(states.has(card))return;
 const own=card.classList.contains('jn722-local-post'), copy=card.querySelector('.post-copy');
 if(!copy)return;
 const panel=make('div','jn723-panel'), bar=make('div','jn723-bar'), thread=make('div','jn723-thread');thread.hidden=true;
 const comments=make('div','jn723-comments'), form=make('form','jn723-reply'), input=make('input','');input.maxLength=1000;input.required=true;
 const saved=window.JNLocalPosts?.get(card);let liked=!!saved?.liked,count=own?0:3, replies=[...(saved?.replies||[])];const persistState=()=>window.JNLocalPosts?.update(card,{liked,replies:[...replies]});
 const heart=button(()=>{liked=!liked;persistState();sync();}), toggle=button(()=>{thread.hidden=!thread.hidden;toggle.setAttribute('aria-expanded',String(!thread.hidden));if(!thread.hidden)input.focus();});
 const send=make('button','quiet-button');send.type='submit';form.append(input,send);thread.append(comments,form);bar.append(heart,toggle);panel.append(bar,thread);
 form.onsubmit=e=>{e.preventDefault();const value=input.value.trim();if(!value)return;replies.push(value);persistState();input.value='';sync();};
 const edit=button(()=>{const area=make('textarea','jn723-edit');area.value=copy.textContent;area.maxLength=5000;const save=button(()=>{if(!area.value.trim()&&!card.querySelector('img'))return;copy.textContent=area.value.trim();window.JNLocalPosts?.update(card,{text:copy.textContent});editor.remove();copy.hidden=false;edit.disabled=false;});const cancel=button(()=>{editor.remove();copy.hidden=false;edit.disabled=false;});const editor=make('div','jn723-editor');save.textContent=t('Save','သိမ်းရန်');cancel.textContent=t('Cancel','မလုပ်တော့ပါ');editor.append(area,save,cancel);copy.after(editor);copy.hidden=true;edit.disabled=true;area.focus();});
 const del=button(async()=>{if(!confirm(t('Delete this local post?','ဤစာကို ဖျက်မလား။')))return;try{await window.JNLocalPosts?.remove(card);}catch(e){console.error(e);alert('Local delete failed');return;}for(const img of card.querySelectorAll('img'))if(img.src.startsWith('blob:'))URL.revokeObjectURL(img.src);card.remove();});
 const menu=make('details','jn-moment-menu'), summary=make('summary','','…');summary.setAttribute('aria-label',t('Post options','ရွေးချယ်စရာများ'));const options=make('div','jn-moment-options');options.append(edit,del);menu.append(summary,options);options.addEventListener('click',()=>menu.open=false);menu.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.open=false;summary.focus();}});if(own)bar.append(menu);
 const meta=make('div','jn-moment-meta'), date=make('div','jn-moment-date'), authorNode=card.querySelector('strong'), stamp=make('time','jn-moment-time'), privacy=make('span','jn-moment-privacy');
 if(authorNode){const avatar=make('span','jn-moment-avatar',authorNode.textContent.trim().charAt(0).toUpperCase());avatar.setAttribute('aria-hidden','true');meta.append(avatar,authorNode);}meta.append(stamp,privacy);card.prepend(date);copy.after(meta);card.classList.add('jn-moment');
 const dateValue=card.dataset.postedAt?new Date(card.dataset.postedAt):null;
 function updateMeta(){const mm=lang?.dataset.current==='my', locale=mm?'my-MM':'en-GB';const valid=dateValue&&!isNaN(dateValue);if(valid){const now=new Date(), yesterday=new Date();yesterday.setDate(now.getDate()-1);date.textContent=dateValue.toDateString()===now.toDateString()?t('Today','ယနေ့'):dateValue.toDateString()===yesterday.toDateString()?t('Yesterday','မနေ့က'):dateValue.toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric'});stamp.dateTime=dateValue.toISOString();stamp.textContent=dateValue.toLocaleTimeString(locale,{hour:'numeric',minute:'2-digit'});}else{date.textContent=t('Undated moment','ရက်စွဲမရှိသော အမှတ်တရ');stamp.textContent='';}privacy.textContent=card.dataset.audience==='shared'?t('Family & guests','မိသားစုနှင့် ဧည့်သည်များ'):t('Family only','မိသားစုသာ');const collection=card.querySelector('.jn-moment-collection');if(collection)collection.textContent=collection.dataset.total+' '+t('photos','ပုံ')+' →';}
 const icon=path=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
 const images=[...card.querySelectorAll('.jn723-grid img')];if(!images.length){const photo=card.querySelector('img');if(photo)images.push(photo);}

 // JN-EDITORIAL-744
 function bento(grid){
   const tiles = [...grid.children].filter(x => !x.hidden);
   const n = tiles.length;

   grid.classList.add('jn-moment-mosaic');
   grid.dataset.visible = n;

   let seed = 0;
   for(const c of grid.dataset.seed || 'moment'){
     seed = (Math.imul(seed,31) + c.charCodeAt(0)) >>> 0;
   }

   const ratios = tiles.map(tile => {
     const img = tile.querySelector('img');
     return img?.naturalWidth && img?.naturalHeight
       ? img.naturalWidth / img.naturalHeight : 1;
   });

   const patterns = {
     1: [
       ['single',[1.5]]
     ],
     2: [
       ['duo',[1,1]],
       ['duo-wide',[1.6,1]],
       ['duo-reverse',[1,1.6]]
     ],
     3: [
       ['trio-left',[0.85,1.5,1.5]],
       ['trio-right',[1.5,1.5,0.85]],
       ['trio-top',[2,1,1]]
     ],
     4: [
       ['quad',[1,1,1,1]],
       ['feature-left',[0.8,1.6,1.6,1.6]],
       ['feature-right',[1.6,1.6,1.6,0.8]],
       ['feature-top',[2.4,1,1,1]],
       ['feature-bottom',[1,1,1,2.4]]
     ]
   };

   const candidates = (patterns[n] || patterns[4])
     .map(([name,targets],i) => {
       const crop = ratios.reduce((sum,r,j) =>
         sum + Math.abs(Math.log(r / (targets[j] || 1))),0);
       const hash = Math.imul(seed ^ (i+1),2654435761) >>> 0;
       return {
         name,
         score: crop + (hash / 4294967295) * 0.65
       };
     }).sort((a,b) => a.score-b.score);

   const variant = candidates[0].name;

   grid.dataset.variant = variant;
   grid.dataset.editorial = variant;
 }
 // JN-EDITORIAL-7446-R1
const photoFallback=new WeakMap();

function gallery(start){const dialog=make('dialog','jn723-gallery'), stage=make('div','jn723-stage'), image=make('img',''), counter=make('span',''), caption=make('div','jn723-caption-view'), controls=make('div','jn723-controls');let index=start,scale=1,x=0,y=0;const points=new Map();let origin=null,pinch=null,lastTap=0,tapTimer;
 const draw=()=>{image.style.transform=`translate(${x}px,${y}px) scale(${scale})`;};const reset=()=>{scale=1;x=y=0;draw();};const show=i=>{index=(i+images.length)%images.length;image.src=images[index].currentSrc||images[index].src;image.alt=images[index].alt;caption.textContent=(images[index].dataset.caption||'').trim();caption.hidden=!caption.textContent;counter.textContent=`${index+1} / ${images.length}`;reset();
    replyInput.value='';
    updateDiscussion();
    scrollLatest();
};const close=button(()=>dialog.close()),prev=button(()=>show(index-1)),next=button(()=>show(index+1));const galleryIcon=path=>`<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
close.innerHTML=galleryIcon('M6 6l12 12M18 6L6 18');
prev.innerHTML=galleryIcon('m15 18-6-6 6-6');
next.innerHTML=galleryIcon('m9 18 6-6-6-6');
close.classList.add('jn-gallery-close');
prev.classList.add('jn-gallery-prev');
next.classList.add('jn-gallery-next');
counter.classList.add('jn-gallery-counter');
close.setAttribute('aria-label',t('Close','ပိတ်ရန်'));
prev.setAttribute('aria-label',t('Previous','ရှေ့ပုံ'));
next.setAttribute('aria-label',t('Next','နောက်ပုံ'));
prev.hidden=next.hidden=images.length<2;
controls.append(counter,close);
stage.append(image);
const body=make('div','jn-gallery-body');
const media=make('div','jn-gallery-media');
const details=make('aside','jn-gallery-details');
const author=make('strong','jn-gallery-author',
    card.querySelector('strong')?.textContent||t('Family post','မိသားစုစာစု'));
const postText=make('div','jn-gallery-post-text',copy.textContent);
postText.hidden=!postText.textContent.trim();

const actions=make('div','jn-gallery-actions');

function currentPhoto(){
    const img=images[index];
    const record=window.JNLocalPosts?.get(card);

    const photo=record?.photos?.find(
        p=>p.photoId===img.dataset.photoId
    );

    if(photo)return photo;

    if(!photoFallback.has(img)){
        photoFallback.set(img,{
            liked:false,
            replies:[]
        });
    }

    return photoFallback.get(img);
}

function savePhoto(){
    const record=window.JNLocalPosts?.get(card);
    if(record){
        window.JNLocalPosts.update(card,{
            photos:record.photos
        });
    }
}

const gHeart=button(()=>{
    const photo=currentPhoto();
    photo.liked=!photo.liked;
    savePhoto();
    updateDiscussion();
});

const gComment=button(()=>{
    discussion.hidden=!discussion.hidden;
    if(!discussion.hidden)scrollLatest();
    gComment.setAttribute('aria-expanded',String(!discussion.hidden));
    if(!discussion.hidden && matchMedia('(min-width:768px)').matches)replyInput.focus();
});

const discussion=make('div','jn-gallery-discussion');
const list=make('div','jn-gallery-replies');
const replyForm=make('form','jn723-reply');
const replyInput=make('input','');
replyInput.maxLength=1000;
replyInput.required=true;
replyInput.placeholder=t('Write a kind reply…','မှတ်ချက်ရေးပါ…');
replyInput.setAttribute('aria-label',replyInput.placeholder);

const replySend=make('button','quiet-button',t('Send','ပို့ရန်'));
replySend.type='submit';
replyForm.append(replyInput,replySend);
discussion.append(list,replyForm);
discussion.hidden=true;
const dismiss=button(()=>{discussion.hidden=true;gComment.setAttribute('aria-expanded','false');gComment.focus();});dismiss.textContent='×';dismiss.setAttribute('aria-label',t('Close comments','မှတ်ချက်ပိတ်ရန်'));dismiss.classList.add('jn-discuss-close');
// JN-EDITORIAL-7444

const discussionHeader=make('div','jn-discuss-header');
const discussionHandle=make('div','jn-discuss-handle');
const discussionTitle=make('strong','jn-discuss-title',
  t('Comments','မှတ်ချက်များ'));

discussionHandle.setAttribute('aria-hidden','true');

dismiss.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

discussionHeader.append(discussionTitle,dismiss);
discussion.prepend(discussionHandle,discussionHeader);

let sheetStart=null;

discussionHeader.addEventListener('touchstart',e=>{
  if(e.target.closest('button'))return;
  sheetStart=e.touches[0].clientY;
},{passive:true});

discussionHeader.addEventListener('touchend',e=>{
  if(sheetStart!==null &&
     e.changedTouches[0].clientY-sheetStart>70 &&
     matchMedia('(max-width:767px)').matches){
    dismiss.click();
  }
  sheetStart=null;
},{passive:true});

discussionHeader.addEventListener('touchcancel',()=>{
  sheetStart=null;
},{passive:true});


function updateDiscussion(){
    const photo=currentPhoto();
    const liked=!!photo.liked;
    const replies=photo.replies;

    discussionTitle.textContent=
        t('Photo comments','ပုံ၏မှတ်ချက်များ')
        +' ('+replies.length+')';

    gHeart.innerHTML=galleryIcon('M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z');
    gHeart.append(document.createTextNode(' '+Number(liked)));
    gHeart.setAttribute('aria-pressed',String(liked));
    gHeart.setAttribute('aria-label',t('Heart reaction','နှစ်သက်မှု'));
    gComment.innerHTML=galleryIcon('M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.7-4.1A8.5 8.5 0 1 1 21 11.5Z');
    gComment.append(document.createTextNode(' '+replies.length));
    gComment.setAttribute('aria-label',t('Comments','မှတ်ချက်များ'));
    gComment.setAttribute('aria-expanded',String(!discussion.hidden));
    list.replaceChildren();
    for(const reply of replies){
        const row=make('div','jn723-comment');
        row.append(make('strong','',t('You','သင်')),make('p','',reply));
        list.append(row);
    }
}


function scrollLatest(){
    requestAnimationFrame(()=>{
        if(discussion.hidden)return;

        const rows=[...list.children];

        if(rows.length>4){
            const first=rows[rows.length-4];
            const last=rows[rows.length-1];
            const height=last.offsetTop+
                last.offsetHeight-first.offsetTop;

            list.style.setProperty(
                'max-height',
                'min('+height+'px,24dvh)',
                'important'
            );
        }else{
            list.style.removeProperty('max-height');
        }

        list.scrollTop=list.scrollHeight;
    });
}

replyForm.onsubmit=e=>{

    e.preventDefault();
    const value=replyInput.value.trim();
    if(!value)return;
    currentPhoto().replies.push(value);
    savePhoto();
    replyInput.value='';
    updateDiscussion();
    scrollLatest();
};

actions.append(gHeart,gComment);
details.append(caption,author,postText,actions);
media.append(stage);
body.append(media);
dialog.classList.add("jn-immersive");
dialog.append(body,controls,prev,next,details,discussion);
updateDiscussion();
document.body.append(dialog);dialog.addEventListener('close',()=>{clearTimeout(tapTimer);dialog.remove();},{once:true});dialog.addEventListener('keydown',e=>{if(e.target.closest('input,textarea'))return;if(e.key==='ArrowLeft')show(index-1);if(e.key==='ArrowRight')show(index+1);});
 const distance=()=>{const [a,b]=[...points.values()];return Math.hypot(a.x-b.x,a.y-b.y);};stage.onpointerdown=e=>{if(e.target.closest('button'))return;stage.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===1)origin={x:e.clientX,y:e.clientY,px:x,py:y};if(points.size===2){pinch={distance:distance(),scale};origin=null;}};stage.onpointermove=e=>{if(!points.has(e.pointerId))return;points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===2&&pinch){scale=Math.max(1,Math.min(4,pinch.scale*distance()/Math.max(1,pinch.distance)));if(scale===1)x=y=0;draw();}else if(points.size===1&&origin&&scale>1){x=origin.px+e.clientX-origin.x;y=origin.py+e.clientY-origin.y;draw();}};stage.onpointerup=e=>{points.delete(e.pointerId);if(origin&&!points.size){const dx=e.clientX-origin.x,dy=e.clientY-origin.y;if(scale===1&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))show(index+(dx<0?1:-1));else if(Math.hypot(dx,dy)<12){const now=Date.now();if(now-lastTap<300){clearTimeout(tapTimer);if(scale>1)reset();else{scale=2;draw();}lastTap=0;}else{lastTap=now;tapTimer=setTimeout(()=>{if(dialog.open&&discussion.hidden){const hide=!details.hidden;details.hidden=hide;}},310);}}}origin=null;pinch=null;};stage.onpointercancel=()=>{points.clear();origin=pinch=null;};image.draggable=false;show(start);dialog.showModal();close.focus();}
 images.forEach((img,i)=>{const open=button(()=>gallery(i));open.classList.add('jn723-photo-open');open.setAttribute('aria-label',t('View photo','ပုံကြည့်ရန်')+' '+(i+1));img.before(open);open.append(img);});const grid=card.querySelector('.jn723-grid');if(grid){
const tiles=[...grid.children];tiles.slice(4).forEach(tile=>tile.hidden=true);grid.dataset.count=String(Math.min(4,images.length));
if(images.length>4){const collection=button(()=>gallery(0));collection.classList.add('jn-moment-collection');collection.dataset.total=images.length;grid.after(collection);}
const layout=()=>bento(grid);if(images.every(img=>img.complete))layout();else Promise.all(images.map(img=>img.decode?.().catch(()=>{})||Promise.resolve())).then(layout);}
 function sync(){updateMeta();heart.innerHTML=icon('M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z');heart.append(document.createTextNode(' '+(count+Number(liked))));heart.setAttribute('aria-pressed',String(liked));heart.setAttribute('aria-label',t('Heart reaction','နှစ်သက်မှု'));toggle.innerHTML=icon('M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.7-4.1A8.5 8.5 0 1 1 21 11.5Z');toggle.append(document.createTextNode(' '+replies.length));toggle.setAttribute('aria-label',t('Comments','မှတ်ချက်များ'));toggle.setAttribute('aria-expanded',String(!thread.hidden));input.placeholder=t('Write a kind reply…','မှတ်ချက်ရေးပါ…');input.setAttribute('aria-label',input.placeholder);send.textContent=t('Send','ပို့ရန်');edit.textContent=t('Edit','ပြင်ရန်');del.textContent=t('Delete','ဖျက်ရန်');comments.replaceChildren();for(const reply of replies){const row=make('div','jn723-comment');row.append(make('strong','',t('You','သင်')),make('p','',reply));comments.append(row);}}
 const mediaBlock=make('div','jn-moment-media'), story=make('div','jn-moment-story'), spread=make('div','jn-moment-spread');
 const collection=card.querySelector('.jn-moment-collection');
 if(grid){mediaBlock.append(grid);spread.append(mediaBlock);card.classList.add('jn-moment-has-media');}
 else if(images.length){mediaBlock.append(images[0].parentElement);spread.append(mediaBlock);card.classList.add('jn-moment-has-media');}
 story.append(copy,meta);if(collection)story.append(collection);story.append(panel);spread.append(story);card.append(spread);
 card.classList.add('jn723-enhanced');states.set(card,sync);sync();
 }
 // JN-EDITORIAL-7443
 function refresh(){for(const card of feed.querySelectorAll('#post-card,.jn722-local-post,.jn725-sample')){enhance(card);states.get(card)?.();}}
 // Observe only added post cards, not our own comment rendering.
 new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('.jn722-local-post,#post-card,.jn725-sample')||n.querySelector?.('.jn722-local-post,#post-card,.jn725-sample')))))refresh();}).observe(feed,{childList:true,subtree:true});
 new MutationObserver(refresh).observe(home,{attributes:true,attributeFilter:['class']});if(lang)new MutationObserver(refresh).observe(lang,{attributes:true,attributeFilter:['data-current']});refresh();
})();
