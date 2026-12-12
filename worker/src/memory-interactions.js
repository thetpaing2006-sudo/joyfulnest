export async function handleMemoryInteractions(request,env,session,mediaId,{json,readJson,guestAllowed}){
 if(!session)return json({error:"Unauthorized."},401);
 const db=env.DB,f=session.family_id,u=session.user_id;
 const media=await db.prepare("SELECT m.id FROM family_media m WHERE m.id=? AND m.family_id=? AND m.moderation_status='approved' AND (?=0 OR EXISTS(SELECT 1 FROM family_memory_albums a JOIN app_settings s ON s.key='album.audience.'||a.id AND s.family_id=a.family_id AND s.scope='family' AND s.value_json='true' WHERE a.id=m.album_id AND a.family_id=m.family_id))").bind(mediaId,f,session.role==="guest"?1:0).first();
 if(!media||!await guestAllowed(env,session,"memories_read"))return json({error:"Memory not found or access restricted."},404);
 if(request.method==="GET"){
 const [comments,reactions]=await Promise.all([db.prepare("SELECT c.id,c.parent_id AS parentId,c.body,c.created_at AS createdAt,u.display_name AS authorName FROM memory_comments c JOIN users u ON u.id=c.author_user_id WHERE c.family_id=? AND c.media_id=? ORDER BY c.created_at DESC,c.id DESC LIMIT 100").bind(f,mediaId).all(),db.prepare("SELECT COUNT(*) AS count,COALESCE(MAX(CASE WHEN user_id=? THEN 1 ELSE 0 END),0) AS mine FROM memory_reactions WHERE family_id=? AND media_id=?").bind(u,f,mediaId).first()]);
 return json({comments:(comments.results||[]).reverse(),count:reactions.count,mine:!!reactions.mine,canComment:await guestAllowed(env,session,"memories_comment"),canReact:await guestAllowed(env,session,"memories_react")});
 }
 if(!["POST","PUT"].includes(request.method))return json({error:"Method not allowed."},405);
 const b=await readJson(request),now=new Date().toISOString();
 if(request.method==="PUT"){if(!await guestAllowed(env,session,"memories_react"))return json({error:"Reaction restricted."},403);if(typeof b?.active!=="boolean")return json({error:"Invalid reaction."},400);if(b.active)await db.prepare("INSERT INTO memory_reactions(family_id,media_id,user_id,reaction,created_at) VALUES(?,?,?,'heart',?) ON CONFLICT(family_id,media_id,user_id) DO NOTHING").bind(f,mediaId,u,now).run();else await db.prepare("DELETE FROM memory_reactions WHERE family_id=? AND media_id=? AND user_id=?").bind(f,mediaId,u).run();return json({ok:true})}
 if(!await guestAllowed(env,session,"memories_comment"))return json({error:"Comment restricted."},403);
 const body=String(b?.body||"").trim(),parentId=b?.parentId?String(b.parentId):null;
 if(!body||body.length>2000)return json({error:"Comment must be 1–2000 characters."},400);
 if(parentId&&!await db.prepare("SELECT id FROM memory_comments WHERE id=? AND family_id=? AND media_id=?").bind(parentId,f,mediaId).first())return json({error:"Reply target not found."},404);
 const id=crypto.randomUUID();await db.prepare("INSERT INTO memory_comments(id,family_id,media_id,author_user_id,parent_id,body,created_at) VALUES(?,?,?,?,?,?,?)").bind(id,f,mediaId,u,parentId,body,now).run();return json({ok:true,id},201);
}
