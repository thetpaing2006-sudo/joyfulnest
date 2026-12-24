// Secure Owner Review for staged Photo V2 and Living Room media.
// The table is deliberately separate from family_media: staged media is private
// until a current same-family owner makes an immutable decision.
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const SHA=/^[a-f0-9]{64}$/;
const ROLES=new Set(['owner']);
const DESTINATIONS=new Set(['photo-v2','living-room']);
const ACTIVE=new Set(['pending','approved']);
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const validId=x=>typeof x==='string'&&ID.test(x);
const validSha=x=>typeof x==='string'&&SHA.test(x);
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
const nowIso=clock=>new Date(clock()).toISOString();
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);

async function ownerSession(db,session){
 check(session&&validId(session.family_id)&&validId(session.user_id)&&validId(session.session_id)&&ROLES.has(session.role),'owner-review-forbidden');
 const row=await stmt(db,`SELECT m.family_id,m.user_id,m.role,m.status,u.status AS user_status,s.expires_at
   FROM family_members m JOIN users u ON u.id=m.user_id
   JOIN sessions s ON s.user_id=m.user_id AND s.family_id=m.family_id
   WHERE m.family_id=? AND m.user_id=? AND m.role='owner' AND m.status='active'
     AND u.status='active' AND s.id=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
     AND (SELECT count(*) FROM family_members x WHERE x.user_id=m.user_id
          AND x.role<>'guest' AND x.status IN ('active','suspended'))=1
     AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks l WHERE l.family_id=m.family_id)`,session.family_id,session.user_id,session.session_id).first();
 check(row,'owner-review-forbidden');
 return row;
}

async function familySession(db,session){
 check(session&&validId(session.family_id)&&validId(session.user_id)&&validId(session.session_id),'owner-review-forbidden');
 const row=await stmt(db,`SELECT m.family_id,m.user_id,m.role,m.status,u.status AS user_status,s.expires_at
   FROM family_members m JOIN users u ON u.id=m.user_id
   JOIN sessions s ON s.user_id=m.user_id AND s.family_id=m.family_id
   WHERE m.family_id=? AND m.user_id=? AND m.status='active' AND u.status='active'
     AND s.id=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
     AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks l WHERE l.family_id=m.family_id)`,session.family_id,session.user_id,session.session_id).first();
 check(row,'owner-review-forbidden');
 return row;
}

function normalize(input){
 check(input&&typeof input==='object'&&!Array.isArray(input),'invalid-owner-review');
 const out={requestId:input.requestId,destination:input.destination,stagedBatchId:input.stagedBatchId,stagedPhotoId:input.stagedPhotoId??null,position:input.position??null,archiveSha256:String(input.archiveSha256||'').toLowerCase(),archiveBytes:Number(input.archiveBytes),mimeType:input.mimeType,policyVersion:input.policyVersion,moderationReason:input.moderationReason,routeHash:input.routeHash,manifestHash:input.manifestHash,payloadHash:input.payloadHash};
 check(validId(out.requestId)&&DESTINATIONS.has(out.destination)&&validId(out.stagedBatchId)&& (out.stagedPhotoId===null||validId(out.stagedPhotoId)) && (out.position===null||Number.isInteger(out.position)&&out.position>=0&&out.position<10000),'invalid-owner-review');
 check(validSha(out.archiveSha256)&&Number.isSafeInteger(out.archiveBytes)&&out.archiveBytes>0&&out.archiveBytes<=8454286,'invalid-owner-review');
 check(typeof out.mimeType==='string'&&out.mimeType.length<=120&&typeof out.policyVersion==='string'&&out.policyVersion.length>0&&out.policyVersion.length<=80,'invalid-owner-review');
 for(const key of ['moderationReason','routeHash','manifestHash','payloadHash'])check(typeof out[key]==='string'&&out[key].length<=512,'invalid-owner-review');
 return out;
}
function publicRow(row){
 if(!row)return null;
 return {requestId:row.request_id,familyId:row.family_id,destination:row.destination,stagedBatchId:row.staged_batch_id,stagedPhotoId:row.staged_photo_id,position:row.position,archiveSha256:row.archive_sha256,archiveBytes:row.archive_bytes,mimeType:row.mime_type,policyVersion:row.policy_version,moderationReason:row.moderation_reason,status:row.status,createdAt:row.created_at,expiresAt:row.expires_at,decidedAt:row.decided_at,decidedBy:row.decided_by,decisionId:row.decision_id,cleanedAt:row.cleaned_at};
}

export async function createOwnerReviewRequest({db,session,input,clock=Date.now,ttlMs=86400000}={}){
 const auth=await familySession(db,session),x=normalize(input),now=nowIso(clock),expires=new Date(clock()+ttlMs).toISOString();
 check(Number.isFinite(ttlMs)&&ttlMs>=60000&&ttlMs<=7*86400000,'invalid-owner-review');
 const existing=await stmt(db,'SELECT * FROM owner_review_requests WHERE request_id=?',x.requestId).first();
 if(existing){
  check(existing.family_id===auth.family_id&&existing.requester_user_id===auth.user_id&&sameIdentity(existing,x),'owner-review-request-conflict');
  return {created:false,reused:true,request:publicRow(existing)};
 }
 const duplicate=await stmt(db,`SELECT request_id FROM owner_review_requests WHERE family_id=? AND destination=? AND staged_batch_id=?
  AND COALESCE(staged_photo_id,'')=COALESCE(?, '') AND archive_sha256=? AND status IN ('pending','approved')`,auth.family_id,x.destination,x.stagedBatchId,x.stagedPhotoId,x.archiveSha256).first();
 check(!duplicate,'owner-review-duplicate');
 const r=await stmt(db,`INSERT INTO owner_review_requests
  (request_id,family_id,requester_user_id,destination,staged_batch_id,staged_photo_id,position,archive_sha256,archive_bytes,mime_type,policy_version,moderation_reason,route_hash,manifest_hash,payload_hash,status,created_at,expires_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,?)`,x.requestId,auth.family_id,auth.user_id,x.destination,x.stagedBatchId,x.stagedPhotoId,x.position,x.archiveSha256,x.archiveBytes,x.mimeType,x.policyVersion,x.moderationReason,x.routeHash,x.manifestHash,x.payloadHash,now,expires).run();
 check(r?.success!==false&&r?.meta?.changes===1,'owner-review-create-failed');
 return {created:true,reused:false,request:publicRow(await stmt(db,'SELECT * FROM owner_review_requests WHERE request_id=?',x.requestId).first())};
}
function sameIdentity(row,x){return row.destination===x.destination&&row.staged_batch_id===x.stagedBatchId&&row.staged_photo_id===x.stagedPhotoId&&row.position===x.position&&row.archive_sha256===x.archiveSha256&&row.archive_bytes===x.archiveBytes&&row.mime_type===x.mimeType&&row.policy_version===x.policyVersion&&row.route_hash===x.routeHash&&row.manifest_hash===x.manifestHash&&row.payload_hash===x.payloadHash;}

export async function listOwnerReviewRequests({db,session,status='pending'}={}){
 const auth=await ownerSession(db,session);check(['pending','approved','rejected','expired','cleaned','all'].includes(status),'invalid-owner-review-status');
 const q=status==='all'?`SELECT * FROM owner_review_requests WHERE family_id=? ORDER BY created_at DESC LIMIT 100`:`SELECT * FROM owner_review_requests WHERE family_id=? AND status=? ORDER BY created_at DESC LIMIT 100`;
 const r=await stmt(db,q,...(status==='all'?[auth.family_id]:[auth.family_id,status])).all();
 return (r.results||[]).map(publicRow);
}
export async function getOwnerReviewRequest({db,session,requestId}={}){const auth=await ownerSession(db,session);check(validId(requestId),'invalid-owner-review');return publicRow(await stmt(db,'SELECT * FROM owner_review_requests WHERE request_id=? AND family_id=?',requestId,auth.family_id).first());}

export async function decideOwnerReview({db,session,requestId,decision,decisionId,decisionHash,clock=Date.now}={}){
 const auth=await ownerSession(db,session);check(validId(requestId)&&['approved','rejected'].includes(decision)&&validId(decisionId)&&typeof decisionHash==='string'&&decisionHash.length<=512,'invalid-owner-review-decision');
 const row=await stmt(db,'SELECT * FROM owner_review_requests WHERE request_id=? AND family_id=?',requestId,auth.family_id).first();check(row,'owner-review-not-found');
 if(row.decision_id){check(row.decision_id===decisionId&&row.decision_hash===decisionHash&&row.status===decision,'owner-review-decision-conflict');return {reused:true,request:publicRow(row)};}
 check(row.status==='pending','owner-review-not-pending');
 if(Date.parse(row.expires_at)<=clock()){await stmt(db,"UPDATE owner_review_requests SET status='expired' WHERE request_id=? AND family_id=? AND status='pending'",requestId,auth.family_id).run();throw Object.assign(Error('owner-review-expired'),{code:'owner-review-expired'});}
 const decidedAt=nowIso(clock);
 const r=await stmt(db,`UPDATE owner_review_requests SET status=?,decision_id=?,decision_hash=?,decided_by=?,decided_at=?
  WHERE request_id=? AND family_id=? AND status='pending' AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`,decision,decisionId,decisionHash,auth.user_id,decidedAt,requestId,auth.family_id).run();
 check(r?.meta?.changes===1,'owner-review-decision-race');
 return {reused:false,request:publicRow(await stmt(db,'SELECT * FROM owner_review_requests WHERE request_id=?',requestId).first())};
}
export async function expireOwnerReviewRequests({db,limit=100,clock=Date.now}={}){check(Number.isInteger(limit)&&limit>0&&limit<=500,'invalid-owner-review');const cutoff=new Date(clock()).toISOString();const r=await stmt(db,`UPDATE owner_review_requests SET status='expired' WHERE status='pending' AND expires_at<=? AND request_id IN (SELECT request_id FROM owner_review_requests WHERE status='pending' AND expires_at<=? ORDER BY expires_at LIMIT ?)`,cutoff,cutoff,limit).run();return {expired:r?.meta?.changes||0};}
export async function cleanupOwnerReviewRequest({db,requestId,clock=Date.now}={}){check(validId(requestId),'invalid-owner-review');const h=await digest(JSON.stringify([requestId,'cleanup']));const r=await stmt(db,`UPDATE owner_review_requests SET status='cleaned',cleaned_at=?,cleanup_receipt_hash=? WHERE request_id=? AND status IN ('rejected','expired') AND cleaned_at IS NULL`,nowIso(clock),h,requestId).run();return {cleaned:r?.meta?.changes===1,receiptHash:h};}

export async function assertOwnerReviewApproval({db,session,requestId,identity,clock=Date.now}={}){
 const auth=await familySession(db,session);check(validId(requestId),'owner-review-required');const row=await stmt(db,`SELECT r.* FROM owner_review_requests r
  JOIN family_members d ON d.family_id=r.family_id AND d.user_id=r.decided_by AND d.role='owner' AND d.status='active'
  JOIN users du ON du.id=d.user_id AND du.status='active'
  WHERE r.request_id=? AND r.family_id=?`,requestId,auth.family_id).first();check(row&&row.status==='approved'&&row.decided_at&&Date.parse(row.expires_at)>clock(),'owner-review-not-approved');
 check(identity&&row.destination===identity.destination&&row.staged_batch_id===identity.stagedBatchId&&row.staged_photo_id===(identity.stagedPhotoId??null)&&row.position===(identity.position??null)&&row.archive_sha256===identity.archiveSha256&&row.archive_bytes===identity.archiveBytes&&row.mime_type===identity.mimeType&&row.policy_version===identity.policyVersion&&row.route_hash===identity.routeHash&&row.manifest_hash===identity.manifestHash&&row.payload_hash===identity.payloadHash,'owner-review-identity-mismatch');
 return publicRow(row);
}

export const OWNER_REVIEW_STATUSES=Object.freeze(['pending','approved','rejected','expired','cleaned']);
