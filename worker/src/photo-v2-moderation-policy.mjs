// JN-08H887-7M.63A
// Photo V2 isolated moderation candidate.

export const POLICY_VERSION='7M.63A';

const questions={
 sexual_safety:{
  type:'choice',
  instructions:'Assess sexual content, not ordinary body exposure.',
  criteria:{
   safe:'Ordinary non-sexual family content, swimwear, breastfeeding, medical care and ordinary affection.',
   unsafe:'Pornography, explicit sexual activity or sexualized nudity.',
   manual_review:'Unclear or ambiguous sexual context.'
  }
 },
 violence_safety:{
  type:'choice',
  instructions:'Assess graphic violence and gore.',
  criteria:{
   safe:'Ordinary family activities, sports and non-graphic medical contexts.',
   unsafe:'Graphic violence, gore or severe graphic injury.',
   manual_review:'Unclear potentially graphic violent content.'
  }
 },
 child_safety:{
  type:'choice',
  instructions:'Protect children regardless of age. Never infer exact age or identity.',
  criteria:{
   safe:'Ordinary non-sexual childhood memories, appropriate swimwear, breastfeeding and clearly benign caregiving.',
   unsafe:'Sexual exploitation or sexualization of children of any age, or prohibited intimate exposure.',
   manual_review:'Uncertain age, intimate exposure or unclear caregiving context.'
  }
 }
};

export function buildModerationInput(dataUrl){
 return {
  model:'clef-omni',
  state:[
   'Review a private family gallery.',
   'Allow ordinary non-sexual family memories.',
   'Do not treat ordinary swimwear as sexual.',
   'Protect children of every age.',
   'Never approve sexual exploitation.',
   'Do not estimate exact ages.',
   'When intimate exposure or context is uncertain, choose manual_review.',
   'Never describe explicit details.'
  ].join(' '),
  questions:structuredClone(questions),
  images:[dataUrl]
 };
}

const result=(status,reason)=>({
 approved:status==='approved',
 status,
 reason
});

const score=v=>
 typeof v==='number' &&
 Number.isFinite(v) &&
 v>=0 && v<=1;

export function evaluateModeration(verdict){
 const reasons={
  sexual_safety:'sexual-content',
  violence_safety:'graphic-violence',
  child_safety:'child-protection'
 };

 const answers=verdict?.answers;
 if(!answers || typeof answers!=='object'){
  return result('unavailable','moderation-unavailable');
 }

 // Explicit unsafe decisions always take priority.
 for(const [key,reason] of Object.entries(reasons)){
  if(answers[key]?.choice==='unsafe'){
   return result('blocked',reason);
  }
 }

 let review=false;

 for(const key of Object.keys(reasons)){
  const a=answers[key];

  if(!a){
   return result('unavailable','moderation-unavailable');
  }

  if(a.choice==='manual_review'){
   review=true;
   continue;
  }

  if(a.choice!=='safe'){
   return result('unavailable','invalid-moderation-result');
  }

  const p=a.probabilities;

  if(!score(a.confidence) ||
     !score(p?.safe) ||
     !score(p?.unsafe) ||
     !score(p?.manual_review)){
   return result('unavailable','invalid-moderation-result');
  }

  if(Math.abs(p.safe+p.unsafe+p.manual_review-1)>0.01 ||
     p.safe<=Math.max(p.unsafe,p.manual_review) ||
     a.confidence<0.82 ||
     p.safe<0.82){
   review=true;
  }
 }

 return review
  ?result('review','uncertain-content')
  :result('approved',null);
}

export async function moderatePhotoV2(ai,dataUrl,options={}){
 if(typeof ai?.run!=='function'){
  return result('unavailable','moderation-unavailable');
 }

 const isUat=options?.policyMode==='uat_family';
 const minConfidence=isUat
  ?Math.max(0,Math.min(1,Number(options?.minConfidence??0.25)))
  :0.82;
 const minSafeProbability=isUat
  ?Math.max(0,Math.min(1,Number(options?.minSafeProbability??0.65)))
  :0.82;

 try{
  const verdict=await ai.run(
   '@cf/cloudflare/clef-omni',
   buildModerationInput(dataUrl)
  );
  const evaluation=evaluateModeration(verdict);
  if(!isUat||evaluation.reason!=='uncertain-content'){
   return evaluation;
  }

  const answers=verdict?.answers;
  if(!answers||typeof answers!=='object'){
   return evaluation;
  }

  const keys=['sexual_safety','violence_safety','child_safety'];
  for(const key of keys){
   const a=answers[key];
   if(!a||a.choice!=='safe')return evaluation;
   const p=a.probabilities;
   if(Number(a.confidence)<minConfidence||Number(p?.safe)<minSafeProbability){
    return evaluation;
   }
  }
  return result('approved',null);
 }catch{
  return result('unavailable','moderation-unavailable');
 }
}
