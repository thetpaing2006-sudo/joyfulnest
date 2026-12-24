// JN-08H887-7M.66C.3
const messages=Object.freeze({
 'sexual-content':[
  'This photo may contain inappropriate sexual content.',
  'လိင်ပိုင်းဆိုင်ရာ မသင့်လျော်သော အကြောင်းအရာ ပါဝင်နိုင်ပါသည်။'
 ],
 'graphic-violence':[
  'This photo may contain graphic violence.',
  'ပြင်းထန်သော အကြမ်းဖက်မှု ပါဝင်နိုင်ပါသည်။'
 ],
 'child-protection':[
  'This photo cannot be posted for child safety reasons.',
  'ကလေးသူငယ်များ၏ ဘေးကင်းလုံခြုံရေးအတွက် ဤဓာတ်ပုံကို တင်၍မရပါ။'
 ],
 'child-protection-review':[
  'This photo could not be cleared for child safety.',
  'ကလေးသူငယ်များ၏ ဘေးကင်းလုံခြုံရေးအတွက် ဤဓာတ်ပုံကို အတည်ပြု၍မရသေးပါ။'
 ],
 'uncertain-content':[
  'The content of this photo could not be verified.',
  'ဓာတ်ပုံ၏ အကြောင်းအရာကို အတည်ပြု၍မရသေးပါ။'
 ],
 'moderation-unavailable':[
  'Photo checking is temporarily unavailable. Please try again later.',
  'ဓာတ်ပုံစစ်ဆေးမှု ခေတ္တမရနိုင်ပါ။ နောက်မှ ပြန်ကြိုးစားပါ။'
 ],
 'unsupported-image':[
  'This photo file could not be read.',
  'ဓာတ်ပုံဖိုင်ကို ဖတ်ရှု၍မရပါ။'
 ],
 'unsafe-content':[
  'This photo cannot be posted.',
  'ဤဓာတ်ပုံကို တင်၍မရပါ။'
 ]
});

export function parseModerationRejection(data,count){
 const statuses={
  'photo-moderation-rejected':'blocked',
  'photo-owner-review-unavailable':'review',
  'photo-owner-review-pending':'review',
  'photo-moderation-unavailable':'unavailable'
 };
 if(!Object.hasOwn(statuses,data?.code)||
    !Number.isInteger(count)||count<1||count>9||
    !Number.isInteger(data.photoIndex)||
    data.photoIndex<0||data.photoIndex>=count||
    typeof data.reason!=='string'||
    !Object.hasOwn(messages,data.reason))return null;

 const hasReviewId=Object.hasOwn(data,'ownerReviewRequestId');

 const reviewId=hasReviewId&&
  typeof data.ownerReviewRequestId==='string'&&
  /^[A-Za-z0-9_-]{1,128}$/.test(data.ownerReviewRequestId)&&
  statuses[data.code]==='review'
   ?data.ownerReviewRequestId:null;

 return Object.freeze({
  ...(reviewId?{ownerReviewRequestId:reviewId}:{}),
  code:data.code,
  moderationStatus:statuses[data.code],
  photoIndex:data.photoIndex,
  reason:data.reason,
  draftUnlockAllowed:
   data.code!=='photo-owner-review-pending'&&
   !hasReviewId&&data.draftUnlockAllowed===true
 });
}

export function moderationWarningText(reason,t=(en,my)=>en){
 const pair=Object.hasOwn(messages,reason)?
  messages[reason]:messages['uncertain-content'];
 return t(...pair);
}
