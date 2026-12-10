# ProcureIQ Cloud (Builder Day 2026)

**Disclosure:** The Supabase integration in this repository (database schema, row-level security,
anonymous auth, persistence code, status panel and verification scripts) was built tonight during
Supabase Builder Day 2026, on top of an **existing** ProcureIQ procurement-decision dashboard that
was created before the event. The dashboard UI and its fictional supplier data are carried over from
that earlier project; only the cloud persistence layer is new.

All data is fictional/synthetic. Live demo: https://procureiq-cloud.vercel.app

Isolated Supabase-backed copy of `dashboard/`. All data is fictional. Original files are untouched.
Live: https://procureiq-cloud.vercel.app

## Reproduce
1. `npx supabase@latest login`
2. From this folder: `npx supabase@latest link --project-ref <ref>`, then
   `npx supabase@latest db push --remote --include-seed` and `npx supabase@latest config push --remote` (enables anonymous sign-ins).
3. `cp config.example.js config.js`; fill the URL and the publishable key
   (`npx supabase@latest projects api-keys --remote=<ref>`). `config.js` is git-ignored. Never use the secret key.
4. Verify: `node verify_live.js`, `node verify_cloudjs.js`, `node e2e_cdp.js <url>` (needs Chrome or Edge, Node 22+).
5. Deploy: copy `index.html styles.css app.js data.js config.js cloud.js` to a clean folder, run `npx vercel@latest deploy --prod`.

Regenerate seed: `node make_seed.js`. See `CURRENT_STATE.md` section 10 for architecture, evidence and limitations.
