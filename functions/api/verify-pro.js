const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
});
const normalize = v => {
  const p = String(v || "").replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(p)) return "254" + p.slice(1);
  return /^254[17]\d{8}$/.test(p) ? p : null;
};
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({}, 405);
  let data;
  try { data = await request.json(); } catch { return json({}, 400); }
  const phone = normalize(data.phone);
  if (!phone) return json({ error: "Invalid Kenyan phone" }, 400);
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "Supabase server configuration missing" }, 503);
  const headers = { apikey: key };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  try {
    const r = await fetch(url + "/rest/v1/pro_users?phone=eq." + encodeURIComponent(phone) + "&select=active,expires_at,device_ids&limit=1", { headers });
    if (!r.ok) throw new Error();
    const rows = await r.json(), row = rows[0];
    if (!row || !row.active || !row.expires_at || new Date(row.expires_at) <= new Date()) return json({ pro: false });
    return json({ pro: false, error: "Device binding requires an authenticated, atomic server-side activation flow before Pro can be safely enabled." });
  } catch { return json({ error: "Unable to verify subscription" }, 503); }
}
