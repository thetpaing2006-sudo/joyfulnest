// Resolve only after server-side membership authorization.
export async function resolveFamilyDatabase(env, authorizedSession) {
 const familyId = authorizedSession?.family_id;
 if (!familyId) throw new Error("Authorized family required");
 const route = await env.DB.prepare(
 "SELECT s.id, s.binding_name, s.status FROM families f JOIN shard_registry s ON s.id=f.shard_id WHERE f.id=?"
 ).bind(familyId).first();
 if (!route || route.status !== "active") throw new Error("Family shard unavailable");
 const db = env[route.binding_name];
 if (!db || typeof db.prepare !== "function") throw new Error("Shard binding unavailable");
 return {db, shardId:route.id};
}
