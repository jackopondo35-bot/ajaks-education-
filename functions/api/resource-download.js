const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
});
export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "GET only" }, 405);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return json({ error: "Invalid resource" }, 400);
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "Server not configured" }, 503);
  const headers = { apikey: key };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  try {
    const r = await fetch(url + "/rest/v1/materials?id=eq." + id + "&select=storage_path,access&limit=1", { headers });
    if (!r.ok) return json({ error: "Database unavailable" }, 503);
    const row = (await r.json())[0];
    if (!row) return json({ error: "Not found" }, 404);
    if (row.access !== "free") return json({ error: "Pro download requires secure login and entitlement verification" }, 403);
    if (!row.storage_path) return json({ error: "File missing" }, 404);
    const sign = await fetch(url + "/storage/v1/object/sign/resources/" + row.storage_path.split("/").map(encodeURIComponent).join("/"), {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 60 })
    });
    if (!sign.ok) return json({ error: "Unable to sign download" }, 503);
    const signed = await sign.json();
    if (!signed.signedURL) return json({ error: "Invalid storage response" }, 503);
    const signedURL = signed.signedURL.startsWith("http") ? signed.signedURL : url + "/storage/v1" + signed.signedURL;
    return json({ url: signedURL });
  } catch { return json({ error: "Download temporarily unavailable" }, 503); }
}
