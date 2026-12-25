AJAKS Educational Elimu — Cloudflare Pages version

WHAT CHANGED
- Replaced browser calls to /.netlify/functions/* with /api/*.
- Converted the three Netlify Functions into Cloudflare Pages Functions:
  /api/verify-pin, /api/verify-pro, and /api/resource-download.
- Kept the existing Supabase project URL and publishable key in index.html. A publishable/anon key is designed for browser use; never put a Supabase secret/service-role key in HTML.
- Kept the existing SQL schema and service worker.

DEPLOYMENT
1. Create a Cloudflare Pages project. For this project, deploy using Git integration or Wrangler CLI because Pages Functions are included; a static-only drag-and-drop deployment may not publish the functions.
2. Put these files at the project root, including the `functions/` directory.
3. If using Wrangler, install Node.js, then from this folder run:
   npx wrangler pages project create ajaks-elimu
   npx wrangler pages deploy . --project-name ajaks-elimu
   (If the project already exists, skip the create command.)
4. In Cloudflare Dashboard → Workers & Pages → your Pages project → Settings → Variables and Secrets, add server-side variables:
   ADMIN_PIN = a long, unique admin PIN
   SUPABASE_URL = your Supabase project URL
   SUPABASE_SECRET_KEY = your Supabase secret key, OR SUPABASE_SERVICE_ROLE_KEY if your project uses the legacy service-role key.
   Mark the Supabase key as a secret. Never add it to index.html or commit it.
5. Redeploy after adding/changing environment variables.
6. In Supabase SQL Editor, inspect setup.sql and run it only after backing up existing data. It creates tables/policies and a private `resources` bucket. Do not run it blindly on a production database.
7. Test the home page, library reads, admin PIN, quiz/note publishing, file upload, and free-resource download.

IMPORTANT LIMITATIONS / SECURITY
- This is a platform migration, not a full security redesign. The admin PIN is still PIN-only and has no rate limiting/session system. Use a strong PIN and do not publicly launch owner publishing until proper authentication and rate limiting are added.
- The Pro verification endpoint intentionally does not grant Pro access. Device binding, verified account login, secure payment confirmation and trial handling are not implemented; do not collect subscriptions on this version.
- Learner signup, discussions, bulk import and live classroom are not implemented.
- Supabase content and server endpoints require internet. The service worker caches only the offline shell.
- Confirm all secrets are configured in Cloudflare before testing server functions.
