/* V7.21.1 — reversible layout, no network or persistence */
(() => {
  const feed=document.getElementById('feed'), home=document.querySelector('.home-shell');
  const composer=document.getElementById('composer-form'), post=document.getElementById('post-card');
  const lang=document.getElementById('jn-language-toggle');
  if(!feed||!home||!composer||!post)return;
  const title=document.getElementById('feed-title');
  const layout=document.createElement('div'); layout.className='jn721-layout';
  const stream=document.createElement('div'); stream.className='jn721-stream';
  const context=document.createElement('aside'); context.className='jn721-context';
  context.innerHTML='<img src="/assets/images/rooms/living-room.webp" alt="" loading="lazy"><h3></h3><p class="jn721-family"></p><p class="jn721-note"></p><p class="jn721-preview"></p>';
  layout.append(stream,context);
  const originalTitle=()=>lang?.dataset.current==='my'?'အိမ်က <em>မှတ်စုလေး</em>':'A note from <em>home</em>';
  function sync(){
    const active=home.classList.contains('jn-v7-feed-view');
    const my=lang?.dataset.current==='my';
    if(active){
      if(!layout.isConnected){ composer.before(layout); stream.append(composer,post); }
      title.textContent=my?'ဧည့်ခန်း':'Living Room';
      context.setAttribute('aria-label',my?'မိသားစုအကြောင်း':'Family context');
      context.querySelector('h3').textContent=my?'အတူတူရှိနေတဲ့ နေရာ':'A place to be together';
      context.querySelector('.jn721-family').textContent=document.querySelector('.space-selector > span:nth-child(2)')?.textContent.trim()|| (my?'တို့မိသားစု':'Our Family');
      context.querySelector('.jn721-note').textContent=my?'နေ့စဉ်အကြောင်းအရာလေးတွေ မိသားစုနဲ့ မျှဝေပါ။':'Share everyday moments with your family.';
      context.querySelector('.jn721-preview').textContent=my?'စမ်းသပ်ပြသမှုသာ ဖြစ်ပါသည်။':'Local preview · sample content';
      feed.lang=my?'my':'en';
    }else if(layout.isConnected){ layout.before(composer,post); layout.remove(); title.innerHTML=originalTitle(); feed.removeAttribute('lang'); }
  }
  const observer=new MutationObserver(sync); observer.observe(home,{attributes:true,attributeFilter:['class']});
  if(lang)observer.observe(lang,{attributes:true,attributeFilter:['data-current']});
  sync();
})();
