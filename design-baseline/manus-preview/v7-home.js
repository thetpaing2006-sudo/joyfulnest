(() => {
 const home=document.querySelector('.home-shell'), panel=document.querySelector('#jn-v718-preview');
 document.addEventListener('click', e=>{
 const el=e.target.closest('[data-target],.brand'); if(!el)return;
 if(el.dataset.target==='feed')home.classList.add('jn-v7-feed-view');
 else if(el.matches('.brand')||['top','jn-v702-spaces'].includes(el.dataset.target))home.classList.remove('jn-v7-feed-view');
 },true);
 // Local mock preview adapter; no network or polling.
 window.JNV7Preview={render(posts){
 const grid=panel.querySelector('.jn-preview-grid'); grid.replaceChildren();
 const items=posts.slice(0,3);panel.hidden=!items.length;grid.style.setProperty('--jn-post-count',items.length||1);
 for(const p of items){
 const article=document.createElement('article');article.className='jn-preview-post';
 const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n};
 if(p.photo){const img=make('img','jn-preview-photo');img.src=p.photo;img.alt='';img.loading='lazy';img.decoding='async';article.append(img);}
 else {const note=make('div','jn-preview-note');note.append(make('p','',p.text));article.append(note);}
 const author=make('div','jn-preview-author'), avatar=make('span','jn-preview-avatar',p.name.slice(0,1));avatar.style.background='#748b91';const copy=make('div','');copy.append(make('strong','',p.name),make('small','',p.time));author.append(avatar,copy);article.append(author);
 if(p.photo)article.append(make('p','',p.text));
 const meta=make('div','jn-preview-meta');meta.append(make('span','','♡ '+(p.likes||0)),make('span','',(p.comments||0)+' comments'));article.append(meta);grid.append(article);
 }
 }};
})();