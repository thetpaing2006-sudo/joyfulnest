export async function onRequest(context) {
  const api = context.env.API;
  if (!api || typeof api.fetch !== "function") {
    return new Response(JSON.stringify({ error: "API service is not connected." }), {
      status: 503,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
    });
  }
  return api.fetch(context.request);
}
