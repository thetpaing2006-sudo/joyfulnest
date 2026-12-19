import {withRecoveryHubPhotos} from './hub-photos.js';
// Stable, family-scoped pagination shared by export and readback.
export const recoveryKinds=["albums","media","posts","comments","reactions"];
export const recoveryTables={albums:"family_memory_albums",media:"family_media",posts:"family_hub_posts",comments:"hub_post_comments",reactions:"hub_post_reactions"};
export async function recoveryRows(db,family,kind,cursor){
 const table=recoveryTables[kind];
 if(!recoveryKinds.includes(kind))throw Error("Invalid manifest kind");
 const key=kind==="reactions"?"hex(post_id)||':'||hex(user_id)":"id";
 const columns=kind==="albums"?"id,name,moment_date,about_notes,book_style,drive_folder_id,drive_account_id":kind==="media"?"id,album_id,drive_file_id,file_name,mime_type,caption,story,photo_date,created_at":kind==="reactions"?"*, "+key+" AS id":"*";
 const rows=(await db.prepare("SELECT "+columns+" FROM "+table+" WHERE family_id=? AND ("+key+")>? ORDER BY "+key+" LIMIT 101").bind(family,cursor).all()).results||[];
 return kind==="posts"?await withRecoveryHubPhotos(db,family,rows):rows;
}
