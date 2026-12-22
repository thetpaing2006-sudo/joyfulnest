// 08A.8/9 — local Memory/Living Room adapter. Not a network request.
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function buildPhotoTransportV2({destination,requestId,albumId=null,audience='family',items}){
 check(['memory','living'].includes(destination)&&id(requestId),'invalid-destination-or-id');
 check(destination==='memory'?id(albumId)&&audience==='family':albumId===null&&['family','guests'].includes(audience),'invalid-destination-scope');
 check(Array.isArray(items)&&items.length>0&&items.length<=9,'invalid-photo-count');
 const photos=items.map(({result,caption=''})=>{
  check(result?.productionReady===false&&['review','candidate'].includes(result.status),'local-candidate-required');
  check(typeof caption==='string'&&caption.length<=300,'invalid-caption');
  const p=result.privateAssets,d=result.cacheCandidates;
  check(p?.archive instanceof Blob&&d?.viewer instanceof Blob&&d.thumbnail instanceof Blob,'missing-candidate');
  check(p.supplement===null||p.supplement instanceof Blob,'invalid-supplement');
  return {archive:p.archive,supplement:p.supplement,viewer:d.viewer,thumbnail:d.thumbnail,caption};
 });
 // No source hash, raw EXIF field values, or claimed family/account authority.
 return {version:2,requestId,destination,albumId,audience,photos};
}
