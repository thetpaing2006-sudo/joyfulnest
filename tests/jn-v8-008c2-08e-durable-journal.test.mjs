import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createPhotoV2DurableJournal,photoV2PublicationIntentHash} from '../worker/src/photo-v2-durable-journal.mjs';
import {createPhotoV2RegistrySelector,createScopedPhotoV2StorageRuntime} from '../worker/src/photo-v2-storage-runtime.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const actor={family_id:'family1',user_id:'user1'},route=[null,'archive','private'];
const manifest={manifestHash:sha('manifest'),routeHash:sha(JSON.stringify(route)),expected:4,route};
import {fakeJournalNamespace} from './photo-v2-durable-double.mjs';
const client=namespace=>createPhotoV2DurableJournal({enabled:true,namespace,familyId:'family1'});
test('08E journal and registry/provider runtime default disabled, no bindings installed',()=>{
 assert.throws(()=>createPhotoV2DurableJournal(),/journal-disabled/);assert.throws(()=>createPhotoV2RegistrySelector(),/provider-registry-disabled/);assert.throws(()=>createScopedPhotoV2StorageRuntime(),/provider-runtime-disabled/);
});
test('08E atomic claim, scope confinement, release and durable route/asset pin across instance restart',async()=>{
 const ns=fakeJournalNamespace(),j=client(ns),claim=await j.claim(actor,'req',manifest);
 assert.equal(claim.sealed,false);assert.deepEqual(await j.lookupRoute(actor,'req'),route);
 await assert.rejects(client(ns).claim(actor,'req',manifest),{code:'reservation-busy'});
 const asset=sha('asset'),binding=sha('binding');
 assert.equal(await j.findDriveAllocation(claim,asset,binding),null);
 assert.equal(await j.pinDriveAllocation(claim,asset,binding,'file1'),'file1');
 assert.equal(await j.pinDriveAllocation(claim,asset,binding,'file2'),'file1');
 await assert.rejects(j.findDriveAllocation(claim,asset,sha('other')),{code:'provider-allocation-changed'});
 assert.equal(await j.release(claim),true);
 ns.restart();const retry=client(ns),c=await retry.claim(actor,'req',manifest);
 assert.equal(await retry.findDriveAllocation(c,asset,binding),'file1');
 assert.deepEqual(await retry.lookupRoute(actor,'req'),route);
 await assert.rejects(retry.lookupRoute({...actor,family_id:'other'},'req'),{code:'invalid-journal-scope'});
 await assert.rejects(retry.lookupRoute(actor,'different'),{code:'invalid-journal-scope'});
});
test('08E expired lease cannot renew, allocate, seal or clear new owner',async()=>{
 const ns=fakeJournalNamespace(),a=client(ns),old=await a.claim(actor,'req',manifest);ns.expire();
 const b=client(ns),current=await b.claim(actor,'req',manifest);
 await assert.rejects(a.refresh(old),{code:'session-lease-lost'});
 await assert.rejects(a.pinDriveAllocation(old,sha('a'),sha('b'),'file'),{code:'session-lease-lost'});
 await assert.rejects(a.seal(old,{verified:4}),{code:'session-lease-lost'});
 assert.equal(await a.release(old),false);
 await assert.rejects(b.seal(current,{verified:3}),{code:'reservation-not-sealable'});
 assert.equal((await b.seal(current,{verified:4})).state,'sealed');await b.release(current);
 ns.restart();const c=client(ns),claim=await c.claim(actor,'req',manifest);assert.equal(claim.sealed,true);
 await assert.rejects(c.pinDriveAllocation(claim,sha('a'),sha('b'),'file'),{code:'invalid-provider-allocation'});
});
test('08E changed route or manifest denied, no new physical allocation on same request',async()=>{
 const ns=fakeJournalNamespace(),j=client(ns),claim=await j.claim(actor,'req',manifest);await j.release(claim);
 await assert.rejects(client(ns).claim(actor,'req',{...manifest,manifestHash:sha('changed')}),{code:'reservation-payload-changed'});
 const changed=['secondary','otherArchive','otherPrivate'];
 await assert.rejects(client(ns).claim(actor,'req',{...manifest,route:changed,routeHash:sha(JSON.stringify(changed))}),{code:'drive-routing-changed'});
 await assert.rejects(client(ns).claim(actor,'req',{...manifest,route:changed}),{code:'drive-routing-changed'});
});
test('08E concurrent independent clients have one durable claim winner',async()=>{
 const ns=fakeJournalNamespace(),results=await Promise.allSettled([client(ns).claim(actor,'req',manifest),client(ns).claim(actor,'req',manifest)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.code,'reservation-busy');
});

test('08H.6.2 durable intent pin survives restart; changed body and old unbound upgrade fail closed',async()=>{
 const ns=fakeJournalNamespace(),j=client(ns),body='private synthetic post',intent=await photoV2PublicationIntentHash(body);
 assert.equal(await photoV2PublicationIntentHash(' '+body+' '),intent);
 const bound={...manifest,publicationIntentHash:intent};
 const claim=await j.claim(actor,'req',bound);await j.release(claim);ns.restart();
 const changed={...bound,publicationIntentHash:await photoV2PublicationIntentHash('different')};
 await assert.rejects(client(ns).claim(actor,'req',changed),{code:'reservation-payload-changed'});
 await assert.rejects(client(ns).claim(actor,'req',manifest),{code:'reservation-payload-changed'});
 const retry=client(ns),c=await retry.claim(actor,'req',bound);await retry.release(c);
 const legacy=client(ns),l=await legacy.claim(actor,'legacy',manifest);await legacy.release(l);ns.restart();
 await assert.rejects(client(ns).claim(actor,'legacy',bound),{code:'reservation-payload-changed'});
 assert.ok(!JSON.stringify([...ns.stores.values()].flatMap(e=>[...e.data.values()])).includes(body));
});
test('08H.6.2 publication authorization and receipt checkpoint require sealed active intent; immutable receipt across restart',async()=>{
 const ns=fakeJournalNamespace(),j=client(ns),intent=await photoV2PublicationIntentHash('');
 const bound={...manifest,publicationIntentHash:intent},claim=await j.claim(actor,'req',bound),receipt={batchId:'batch1',postId:null,photoIds:['photo1']};
 await assert.rejects(j.publicationFence(claim,intent),{code:'reservation-not-sealable'});
 await assert.rejects(j.confirmPublication(claim,intent,receipt),{code:'reservation-not-sealable'});
 await j.seal(claim,{verified:4});
 await assert.rejects(j.publicationFence(claim,sha('different')),{code:'reservation-payload-changed'});
 const fence=await j.publicationFence(claim,intent);
 assert.deepEqual({...fence,expiresAt:0},{scope:claim.scope,manifestHash:manifest.manifestHash,routeHash:manifest.routeHash,publicationIntentHash:intent,expiresAt:0});
 assert.ok(fence.expiresAt>Date.now());
 assert.equal(await j.confirmPublication(claim,intent,receipt),true);
 await j.release(claim);ns.restart();const retry=client(ns),c=await retry.claim(actor,'req',bound);
 assert.equal(await retry.confirmPublication(c,intent,{...receipt,reused:true}),true);
 await assert.rejects(retry.confirmPublication(c,intent,{...receipt,photoIds:['photo2']}),{code:'publication-receipt-conflict'});
 assert.throws(()=>retry.confirmPublication(c,intent,{...receipt,photoIds:['photo1','photo1']}),{code:'invalid-publication-receipt'});
 await assert.rejects(j.confirmPublication(claim,intent,receipt),{code:'session-lease-lost'});
 ns.expire();await assert.rejects(retry.confirmPublication(c,intent,receipt),{code:'session-lease-lost'});
});
