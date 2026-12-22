// Cross-account Geo service: never send personal or family identifiers.
export const GEO_DATASET_VERSION = "1.0.0";
export function geoCoordinate(latitude, longitude) {
  if (typeof latitude !== "number" || typeof longitude !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const fixed = value => Number(value.toFixed(3)).toFixed(3); // canonicalize negative zero
  const lat = fixed(latitude), lon = fixed(longitude);
  return { latitude: Number(lat), longitude: Number(lon), coordKey: lat + "," + lon };
}

export function validGeoToken(token) {
  return typeof token === "string" && /^[A-Za-z0-9_-]{32,256}$/.test(token);
}

function config(env) {
  if (!env.JN_GEO_SERVICE_URL || !env.JN_GEO_SERVICE_TOKEN) return { status: "key_missing" };
  if (!validGeoToken(env.JN_GEO_SERVICE_TOKEN)) return { status: "key_invalid_format" };
  try {
    const url = new URL(env.JN_GEO_SERVICE_URL);
    if (url.protocol !== "https:" || url.username || url.password ||
        url.search || url.hash || url.pathname !== "/resolve") throw Error();
    return { url: url.href, token: env.JN_GEO_SERVICE_TOKEN };
  } catch { return { status: "key_invalid_format" }; }
}
export const geoConfigured = env => Boolean(config(env).url);

export async function requestGeoLocation(env, latitude, longitude, fetcher = fetch) {
  const c = config(env);
  if (!c.url) return c;
  const point = geoCoordinate(latitude, longitude);
  if (!point) return { status: "bad_request" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetcher(c.url, {
      // Manual is supported on older Workers compatibility dates; reject
      // non-2xx below without following or forwarding the Bearer token.
      method: "POST", redirect: "manual", signal: controller.signal,
      headers: { Authorization: "Bearer " + c.token, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ latitude: point.latitude, longitude: point.longitude }),
    });
    if (!response.ok) return {
      status: response.status === 401 || response.status === 403 ? "key_rejected" :
        response.status === 429 ? "provider_limit" :
        response.status === 400 ? "bad_request" : "provider_error",
      httpStatus: response.status,
    };
    let payload;
    try { payload = await response.json(); } catch { return { status: "invalid_response" }; }
    if (payload?.status === "no_match") return { status: "no_match" };
    const result = payload?.location;
    if (payload?.status !== "resolved" || result?.coordKey !== point.coordKey ||
        result.datasetVersion !== GEO_DATASET_VERSION ||
        typeof result.displayName !== "string" || !result.displayName.trim() ||
        result.displayName.length > 250 ||
        !["d1_cache", "joyfulnest_geo"].includes(result.source)) return { status: "invalid_response" };
    return { status: "resolved", place: { name: result.displayName.trim(), area: "", source: "joyfulnest_geo" } };
  } catch { return { status: "network_error" }; }
  finally { clearTimeout(timer); }
}
