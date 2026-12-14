// Provider acceptance is not proof of delivery. Ambiguous failures must not trigger automatic failover.
export const EMAIL_ROUTES = Object.freeze({
  invitation: Object.freeze({from:"invite@joyfulnest.life",providers:Object.freeze(["brevo","mailjet","resend"])}),
  security: Object.freeze({from:"noreply@joyfulnest.life",providers:Object.freeze(["resend","brevo","mailjet"])}),
  notification: Object.freeze({from:"notification@joyfulnest.life",providers:Object.freeze(["brevo","mailjet","resend"])})
});
export function providerConfigured(env,provider){
  return Boolean(provider==="brevo"?env.BREVO_API_KEY:provider==="resend"?env.RESEND_API_KEY:provider==="mailjet"?env.MAILJET_API_KEY&&env.MAILJET_SECRET_KEY:false);
}
export async function submitEmail(env,provider,message,fetcher=fetch,settings=null){
  const route=(settings?.routes||EMAIL_ROUTES)[message.type];
  if(!route||!providerConfigured(env,provider))return {state:"unavailable",provider};
  const from=route.from, name=settings?.brand?.name||"Joyfulnest";
  const {to,subject,html,text}=message;
  if(typeof to!=="string"||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)||typeof subject!=="string"||/[\r\n]/.test(subject)||typeof html!=="string"||typeof text!=="string")throw new Error("Invalid email message");
  let url,headers,body;
  if(provider==="brevo"){
    url="https://api.brevo.com/v3/smtp/email";
    headers={"api-key":env.BREVO_API_KEY};
    body={sender:{name,email:from},to:[{email:to}],subject,htmlContent:html,textContent:text};
  }else if(provider==="mailjet"){
    url="https://api.mailjet.com/v3.1/send";
    headers={Authorization:"Basic "+btoa(env.MAILJET_API_KEY+":"+env.MAILJET_SECRET_KEY)};
    body={Messages:[{From:{Email:from,Name:name},To:[{Email:to}],Subject:subject,HTMLPart:html,TextPart:text}]};
  }else{
    url="https://api.resend.com/emails";
    headers={Authorization:"Bearer "+env.RESEND_API_KEY};
    if(message.id)headers["Idempotency-Key"]=message.id;
    body={from:name+" <"+from+">",to:[to],subject,html,text};
  }
  try{
    const response=await fetcher(url,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    if(response.ok){
      const data=await response.json();
      const id=provider==="brevo"?data.messageId:provider==="resend"?data.id:data.Messages?.[0]?.To?.[0]?.MessageUUID;
      return id?{state:"accepted",provider,id:String(id),status:response.status}:{state:"unknown",provider,status:response.status};
    }
    // Only explicit throttling or credential rejection is eligible for failover.
    return {state:[401,403,429].includes(response.status)?"unavailable":response.status>=500?"unknown":"rejected",provider,status:response.status};
  }catch{return {state:"unknown",provider};}
}
