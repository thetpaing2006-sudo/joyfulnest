// Draft-only framing. Never changes uploaded image bytes.
export function cropPosition(iw,ih,w,h,box){
 if(!box||![iw,ih,w,h].every(n=>Number.isFinite(n)&&n>0))return null;
 const scale=Math.max(w/iw,h/ih),cw=w/scale,ch=h/scale;
 if(box.width>cw||box.height>ch)return null;
 const axis=(size,crop,start,length)=>size<=crop?50:100*Math.max(0,Math.min(size-crop,start+length/2-crop/2))/(size-crop);
 return [axis(iw,cw,box.x,box.width),axis(ih,ch,box.y,box.height)];
}
export function faceUnion(faces){if(!faces.length)return null;const b=faces.map(f=>f.boundingBox);const x=Math.min(...b.map(r=>r.x)),y=Math.min(...b.map(r=>r.y)),r=Math.max(...b.map(r=>r.x+r.width)),d=Math.max(...b.map(r=>r.y+r.height));return {x,y,width:r-x,height:d-y};}
