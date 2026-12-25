export function createOwnerReviewPreview({
 client,
 active,
 onDecision=null,
 translate=(en,my)=>en
}){
 let dialog=null;
 let objectUrl=null;
 let controller=null;
 let generation=0;
 let lifecycleTimer=null;

 function checkLifecycle(){
  if(dialog&&(!active()||document.hidden))close();
 }

 function close(){
  generation++;

  if(lifecycleTimer!==null){
   clearInterval(lifecycleTimer);
   lifecycleTimer=null;
  }

  document.removeEventListener(
   'visibilitychange',checkLifecycle
  );
  window.removeEventListener('pagehide',close);
  window.removeEventListener('hashchange',close);

  controller?.abort();
  controller=null;

  if(objectUrl){
   URL.revokeObjectURL(objectUrl);
   objectUrl=null;
  }

  const previous=dialog;
  dialog=null;

  if(previous){
   if(previous.open)previous.close();
   previous.remove();
  }
 }

 async function open(requestId){
  close();

  if(!active()||document.hidden)return false;

  const current=++generation;
  controller=new AbortController();

  const panel=document.createElement('dialog');
  panel.className='jn-owner-review-preview';
  panel.setAttribute('aria-label',
   translate('Photo preview','ဓာတ်ပုံ ကြိုတင်ကြည့်ရန်')
  );

  const button=document.createElement('button');
  button.type='button';
  button.className='jn-owner-review-btn';
  button.textContent=translate('Close','ပိတ်ရန်');

  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent=translate(
   'Loading preview…','ရယူနေပါသည်…'
  );

  const image=document.createElement('img');
  image.alt=translate('Photo awaiting review',
   'စစ်ဆေးရန် စောင့်ဆိုင်းနေသော ဓာတ်ပုံ');
  image.hidden=true;

  image.style.maxWidth='100%';
  image.style.maxHeight='65vh';
  image.style.objectFit='contain';

  const actions=document.createElement('div');
  actions.className='jn-owner-review-actions';
  actions.hidden=true;

  const approve=document.createElement('button');
  approve.type='button';
  approve.className='jn-owner-review-approve';
  approve.textContent=translate('Approve','ခွင့်ပြုရန်');
  approve.disabled=true;

  const reject=document.createElement('button');
  reject.type='button';
  reject.className='jn-owner-review-btn';
  reject.textContent=translate('Reject','ငြင်းပယ်ရန်');
  reject.disabled=true;

  actions.append(approve,reject);

  panel.append(button,status,image,actions);
  document.body.append(panel);
  dialog=panel;

  button.onclick=close;

  panel.addEventListener('cancel',event=>{
   event.preventDefault();
   if(dialog===panel)close();
  });

  panel.addEventListener('close',()=>{
   if(dialog===panel)close();
  });

  const valid=()=>current===generation&&
   dialog===panel&&panel.isConnected&&active();

  try{
   panel.showModal();

   document.addEventListener(
    'visibilitychange',checkLifecycle
   );
   window.addEventListener('pagehide',close);
   window.addEventListener('hashchange',close);

   lifecycleTimer=setInterval(checkLifecycle,100);

   const blob=await client.preview(requestId,{
    signal:controller.signal
   });

   if(!valid()){
    if(dialog===panel)close();
    return false;
   }

   objectUrl=URL.createObjectURL(blob);
   image.src=objectUrl;

   await image.decode();

   if(!valid()){
    if(dialog===panel)close();
    return false;
   }

   image.hidden=false;
   status.textContent='';

   if(typeof onDecision==='function'){
    actions.hidden=false;
    approve.disabled=false;
    reject.disabled=false;

    let submitting=false;
    let selectedDecision=null;
    let decisionId=null;

    async function submit(decision){
     if(!valid()||submitting)return;
     if(selectedDecision&&selectedDecision!==decision)return;

     const message=decision==='approved'
      ?translate(
       'Approve this photo? Approval does not publish it automatically.',
       'ဤဓာတ်ပုံကို ခွင့်ပြုမည်လား။ အလိုအလျောက် မျှဝေမည်မဟုတ်ပါ။'
      )
      :translate(
       'Reject this photo? This decision cannot be undone.',
       'ဤဓာတ်ပုံကို ငြင်းပယ်မည်လား။ ဆုံးဖြတ်ချက်ကို ပြန်ပြင်၍မရပါ။'
      );

     if(!window.confirm(message)||!valid())return;

     if(!decisionId){
      decisionId=crypto.randomUUID();
      selectedDecision=decision;
     }

     submitting=true;
     approve.disabled=true;
     reject.disabled=true;

     status.textContent=translate(
      'Saving decision…','ဆုံးဖြတ်ချက် သိမ်းဆည်းနေပါသည်…'
     );

     try{
      const result=await onDecision(
       requestId,decision,decisionId
      );

      if(!valid())return;

      if(result?.confirmed!==true)
       throw Error('decision-not-confirmed');

      close();

     }catch{
      if(!valid())return;

      status.textContent=translate(
       'Decision not confirmed. Retry the same decision.',
       'ဆုံးဖြတ်ချက် အတည်မပြုနိုင်သေးပါ။ ထပ်မံကြိုးစားပါ။'
      );

      approve.disabled=selectedDecision!=='approved';
      reject.disabled=selectedDecision!=='rejected';

     }finally{
      submitting=false;
     }
    }

    approve.onclick=()=>void submit('approved');
    reject.onclick=()=>void submit('rejected');
   }
   return true;

  }catch{
   if(!valid()){
    if(dialog===panel)close();
    return false;
   }

   if(objectUrl){
    URL.revokeObjectURL(objectUrl);
    objectUrl=null;
   }

   image.removeAttribute('src');
   image.hidden=true;

   status.textContent=translate(
    'Preview unavailable. Please retry.',
    'ဓာတ်ပုံ ကြည့်၍မရပါ။ ပြန်စမ်းပါ။'
   );

   return false;
  }
 }

 return Object.freeze({open,close});
}
