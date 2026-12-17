# expowebsite

## Davlink QR redirect manager

The Cloudflare Worker + KV implementation is in `src/worker.js`.
Deployment configuration is in `wrangler.jsonc`.

See the deployment instructions below:

1. Create a Cloudflare Workers KV namespace named `davlink-links`.
2. Replace `PASTE_KV_NAMESPACE_ID_HERE` in `wrangler.jsonc` with its namespace ID.
3. Connect this repository to Cloudflare Workers Builds. Use root directory `/`, no build command, and deploy command `npx wrangler deploy`.
4. Add Worker secrets `ADMIN_PASSWORD` and `SESSION_SECRET` (a long random value of at least 32 characters).
5. The configured custom domain is `go.davlink.space`. The `davlink.space` zone must be Active in Cloudflare. Cloudflare provisions HTTPS for a Worker Custom Domain automatically.
6. If the subdomain already has a conflicting DNS record, remove it before adding the Worker Custom Domain.

The public short URLs intentionally work without a password; only the admin UI and management API require authentication. Do not commit secrets to GitHub. Enable Cloudflare account 2FA and rate-limit login attempts where available.
