const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
});
const normalizePhone = v => {
  const p = String(v || "").replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(p)) return "254" + p.slice(1);
  if (/^254[17]\d{8}$/.test(p)) return p;
  return null;
};
const same = (a, b) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
};
const digest = async value => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "POST only" }, 405);
  const raw = await request.text();
  if (raw.length > 8_000_000) return json({ error: "Payload too large" }, 413);
  let data;
  try { data = JSON.parse(raw || "{}"); } catch { return json({ error: "Invalid JSON" }, 400); }
  const expected = env.ADMIN_PIN;
  if (!expected) return json({ error: "ADMIN_PIN missing" }, 503);
  if (!same(await digest(String(data.pin || "")), await digest(String(expected))))
    return json({ valid: false, error: "Incorrect PIN" }, 403);
  if (!data.action) return json({ valid: true });
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "Server Supabase credentials missing" }, 503);
  const headers = { apikey: key, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  async function write(table, record, method = "POST", query = "") {
    const r = await fetch(url + "/rest/v1/" + table + query, { method, headers, body: JSON.stringify(record) });
    if (!r.ok) throw new Error("Supabase " + table + " write failed (" + r.status + ")");
  }
  const x = data.record || {};
  try {
    if (data.action === "quiz") {
      if (!x.question || !x.subject || !["A", "B", "C", "D"].includes(x.correct_letter)) return json({ error: "Question, subject and answer required" }, 400);
      await write("quizzes", { subject: String(x.subject).slice(0,120), topic: String(x.topic||"").slice(0,120), question: String(x.question).slice(0,2000), option_a: String(x.option_a||"").slice(0,1000), option_b: String(x.option_b||"").slice(0,1000), option_c: String(x.option_c||"").slice(0,1000), option_d: String(x.option_d||"").slice(0,1000), correct_letter: x.correct_letter, explanation: String(x.explanation||"").slice(0,4000) });
    } else if (data.action === "notes") {
      if (!x.title || !x.body) return json({ error: "Title and note required" }, 400);
      await write("notes", { title: String(x.title).slice(0,200), subject: String(x.subject||"").slice(0,120), body: String(x.body).slice(0,50000) });
    } else if (data.action === "content") {
      await write("settings", { key: "announcement", value: String(x.value||"").slice(0,500) }, "POST", "?on_conflict=key");
    } else if (data.action === "phones") {
      const phone = normalizePhone(x.phone), days = Number(x.days);
      if (!phone || ![7,21,30,90].includes(days)) return json({ error: "Invalid phone or duration" }, 400);
      await write("pro_users", { phone, active: true, expires_at: new Date(Date.now()+days*86400000).toISOString(), device_ids: [] }, "POST", "?on_conflict=phone");
    } else if (data.action === "files") {
      const allowed = ["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation","image/jpeg","image/png"];
      if (!allowed.includes(x.mime) || typeof x.base64 !== "string") return json({ error: "Unsupported file or size" }, 400);
      let binary;
      try { binary = atob(x.base64); } catch { return json({ error: "Invalid file data" }, 400); }
      if (!binary.length || binary.length > 4*1024*1024) return json({ error: "Unsupported file or size" }, 400);
      const bytes = new Uint8Array(binary.length);
      for (let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i);
      const filename = crypto.randomUUID()+"-"+String(x.filename||"upload").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-80);
      const sh = { apikey: key, "Content-Type": x.mime, "x-upsert": "false" };
      if (!key.startsWith("sb_secret_")) sh.Authorization = "Bearer " + key;
      const upload = await fetch(url+"/storage/v1/object/resources/"+filename, { method:"POST", headers:sh, body:bytes });
      if (!upload.ok) throw new Error("Storage upload failed ("+upload.status+")");
      await write("materials", { title:String(x.title||x.filename||"Resource").slice(0,200), category:String(x.category||"Lecture notes").slice(0,120), access:x.access==="pro"?"pro":"free", url:"", storage_path:filename });
    } else return json({ error: "Unknown action" }, 400);
    return json({ ok: true });
  } catch (e) { return json({ error: e.message || "Request failed" }, 503); }
}
