// B2.04A: internal preflight decision only.
// Caller must authorize session and destination.
// This function never retires or unlocks a request.

import {findDuplicateArchiveIndices}
 from './photo-v2-publication.mjs';

export async function inspectDuplicatePreflight({
 db,session,requestId,archiveHashes,journal
}){
 const state=await journal.lookupReservationState(
  session,requestId
 );

 if(['started','sealed','published','rejected'].includes(state)){
  return {state,checked:false,duplicateIndices:[]};
 }

 if(state!=='unstarted'){
  throw Object.assign(Error('invalid-reservation-state'),{
   code:'invalid-reservation-state'
  });
 }

 // B2.05E: preserve existing D1 publication replay.
 const prior=await db.prepare(
  'SELECT 1 FROM photo_v2_batches WHERE family_id=? AND user_id=? AND request_id=?'
 ).bind(
  session.family_id,session.user_id,requestId
 ).first();

 if(prior){
  return {
   state:'published',
   checked:false,
   duplicateIndices:[]
  };
 }

 const duplicateIndices=await findDuplicateArchiveIndices(
  db,session.family_id,archiveHashes
 );

 return {state,checked:true,duplicateIndices};
}
