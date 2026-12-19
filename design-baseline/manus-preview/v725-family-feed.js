/* Local preview fixtures only; never an authorization boundary. */
(() => {
 const feed=document.querySelector('#feed'), home=document.querySelector('.home-shell'), form=document.querySelector('#composer-form'), lang=document.querySelector('#jn-language-toggle');
 if(!feed||!home||!form)return;
 const t=(en,mm)=>lang?.dataset.current==='my'?mm:en;
 const families=[{id:'primary',name:'Tan Family',canPost:true},{id:'second',name:'River Family',canPost:true},{id:'readonly',name:'Garden Family',canPost:false}];
 const allowed=new Set(families.map(f=>f.id));
 const make=(tag,cls,txt)=>{const n=document.createElement(tag);n.className=cls;if(txt)n.textContent=txt;return n;};
 const controls=make('div','jn725-controls'), modeLabel=make('label',''), modeText=make('span',''), mode=make('select',''), filterLabel=make('label',''), filterText=make('span',''), filter=make('select','');
 modeLabel.append(modeText,mode);filterLabel.append(filterText,filter);controls.append(modeLabel,filterLabel);feed.querySelector('.section-head').after(controls);
 const destinationLabel=make('label','jn725-destination'), destinationText=make('span',''), destination=make('select','');destinationLabel.append(destinationText,destination);form.querySelector('.jn722-tools').prepend(destinationLabel);
 const option=(select,value,label)=>{const o=make('option','',label);o.value=value;select.append(o);};
 option(mode,'member','Member');option(mode,'guest','Guest');
 const guest=()=>mode.value==='guest';
 const original=feed.querySelector('#post-card');original.dataset.family='primary';original.dataset.audience='family';original.dataset.mode='member';
 const samples=[['primary','A little sunshine in the garden.','Jo Tan'],['second','We made pancakes together today.','River Family'],['readonly','A quiet afternoon with the family.','Garden Family']];
 for(const [family,copy,author] of samples){const card=make('article','post-card jn725-sample');card.dataset.family=family;card.dataset.audience='shared';card.dataset.mode='guest';card.append(make('strong','',author),make('p','post-copy',copy));original.after(card);}
 function choices(){const old=filter.value, dest=destination.value;filter.replaceChildren();option(filter,'all',t('All families','မိသားစုအားလုံး'));for(const f of families.filter(f=>allowed.has(f.id)))option(filter,f.id,f.name);filter.value=[...filter.options].some(o=>o.value===old)?old:'all';destination.replaceChildren();option(destination,'',t('Choose family','မိသားစုရွေးပါ'));for(const f of families.filter(f=>allowed.has(f.id)&&f.canPost))option(destination,f.id,f.name);destination.value=[...destination.options].some(o=>o.value===dest)?dest:allowed.has('primary')?'primary':'';}
 function sync(){const active=home.classList.contains('jn-v7-feed-view');controls.hidden=!active;filterLabel.hidden=!guest();destinationLabel.hidden=!guest();form.querySelector('.jn722-privacy').hidden=guest();modeText.textContent=t('Preview role','စမ်းသပ်အခန်းကဏ္ဍ');mode.options[0].textContent=t('Family member','မိသားစုဝင်');mode.options[1].textContent=t('Guest','ဧည့်သည်');filterText.textContent=t('Feed','မျှဝေချက်များ');destinationText.textContent=t('Post to','မျှဝေမည့်မိသားစု');filter.options[0].textContent=t('All families','မိသားစုအားလုံး');destination.options[0].textContent=t('Choose family','မိသားစုရွေးပါ');for(const card of feed.querySelectorAll('[data-family][data-audience]')){const id=card.dataset.family;const visible=guest()?allowed.has(id)&&card.dataset.audience==='shared'&&(filter.value==='all'||filter.value===id):card.dataset.mode==='member';card.hidden=!visible;let label=card.querySelector('.jn725-source');if(!label){label=make('small','jn725-source');card.prepend(label);}label.textContent=families.find(f=>f.id===id)?.name||'';label.hidden=!guest();}}
 choices();destination.value='primary';mode.onchange=()=>{filter.value='all';destination.value=allowed.has('primary')?'primary':'';sync();};filter.onchange=sync;
 window.JN725Route=()=>{if(!guest())return {family:'primary',guest:false};const f=families.find(f=>f.id===destination.value&&f.canPost&&allowed.has(f.id));if(!f){destination.focus();return false;}return {family:f.id,guest:true};};
 // Test-only revocation hook; no server access or persistence.
 window.JN725Preview={revoke(id){allowed.delete(id);choices();sync();}};
 new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&n.matches?.('.jn722-local-post'))))sync();}).observe(feed,{childList:true,subtree:true});
 new MutationObserver(sync).observe(home,{attributes:true,attributeFilter:['class']});if(lang)new MutationObserver(sync).observe(lang,{attributes:true,attributeFilter:['data-current']});sync();
})();
