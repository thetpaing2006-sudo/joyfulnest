import {deviceRecoveryPage,verifyDeviceRecoveryPage} from './hub-device-recovery.mjs';
// Add publication identity and audience without changing prior C2B manifest schema.
// Only the future locked recovery job may call this adapter.
export async function devicePublishedRecoveryPage(db,family,cursor='',limit=10){
 const page=await deviceRecoveryPage(db,family,cursor,limit);
 if(!page.items.length)return {...page,kind:'hub-device-posts'};
 const batches=[...new Set(page.items.map(p=>p.batch_id))];
 const {results=[]}=await db.prepare(`SELECT l.batch_id,l.post_id,l.payload_hash,p.body,p.deleted_at,p.author_user_id,p.visibility,p.created_at,p.updated_at,
 CASE WHEN a.key IS NOT NULL THEN 'guests' ELSE 'family' END AS audience
 FROM hub_device_posts l JOIN family_hub_posts p ON p.id=l.post_id AND p.family_id=l.family_id
 LEFT JOIN app_settings a ON a.key='hub.audience.'||p.id AND a.family_id=p.family_id AND a.scope='family' AND a.value_json='true'
 WHERE l.family_id=? AND l.batch_id IN(SELECT value FROM json_each(?))`).bind(family,JSON.stringify(batches)).all();
 const map=new Map(results.map(p=>[p.batch_id,p]));
 return {...page,kind:'hub-device-posts',items:page.items.map(p=>({...p,publication:map.get(p.batch_id)||null}))};
}
export async function verifyPublishedRecoveryPage(adapter,page){
 if(page?.kind!=='hub-device-posts')throw Error('Invalid device post recovery page');
 return verifyDeviceRecoveryPage(adapter,{...page,kind:'hub-device-photos'});
}
