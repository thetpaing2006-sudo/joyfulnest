const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const DEFAULT_BRAND={name:"Joyfulnest",logo:"https://joyfulnest.life/assets/brand/joyfulnest-logo.png",color:"#756044"};
export function renderEmail({heading,body,buttonText,actionUrl,footer,brand=DEFAULT_BRAND,lang="en"}){
 const name=escapeHtml(brand.name||DEFAULT_BRAND.name);
 const logo=new URL(brand.logo||DEFAULT_BRAND.logo);
 if(logo.protocol!=="https:"||logo.hostname!=="joyfulnest.life"||logo.username||logo.password)throw new Error("Invalid brand logo");
 const color=/^#[0-9a-f]{6}$/i.test(brand.color)?brand.color:DEFAULT_BRAND.color;
 let action="";
 if(actionUrl){const u=new URL(actionUrl);if(u.origin!=="https://joyfulnest.life"||u.username||u.password)throw new Error("Invalid action URL");action='<p><a style="display:inline-block;padding:14px 24px;border-radius:8px;background:'+color+';color:#fff;text-decoration:none" href="'+escapeHtml(u.href)+'">'+escapeHtml(buttonText||"Continue")+'</a></p>';}
 const html='<!doctype html><html lang="'+(lang==="my"?"my":"en")+'"><body style="margin:0;background:#f5f2ed;font-family:Arial,sans-serif;color:#302b25"><table role="presentation" width="100%"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:16px"><tr><td style="padding:32px"><img width="160" style="max-width:100%;height:auto" src="'+escapeHtml(logo.href)+'" alt="'+name+'"><h1 style="font-size:24px">'+escapeHtml(heading)+'</h1><p style="line-height:1.7">'+escapeHtml(body).replace(/\n/g,"<br>")+'</p>'+action+'<hr style="border:0;border-top:1px solid #e7e2db"><p style="font-size:12px;color:#655e55">'+escapeHtml(footer||brand.name||DEFAULT_BRAND.name)+'</p></td></tr></table></td></tr></table></body></html>';
 return {html,text:[heading,body,actionUrl,footer||brand.name||DEFAULT_BRAND.name].filter(Boolean).join("\n\n")};
}
