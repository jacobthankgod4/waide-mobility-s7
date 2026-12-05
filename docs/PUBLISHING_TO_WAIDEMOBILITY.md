# Publishing the console and the site

The Waide Mobility marketing site and the Waide Procurement OS (WPOS) console
are one Next.js application in one repository. This note records how they fit
together, what is public, and how to publish a change.

## Layout

| Path | What it is | Served at |
| --- | --- | --- |
| `public/` | Hand-written marketing pages, CSS, JS and imagery | `/`, `/about.html`, ... |
| `app/automation/` | WPOS console routes | `/automation`, `/automation/opportunities`, ... |
| `pages/api/` | Site endpoints: enquiry and AgentMail | `/api/enquiry`, `/api/agent-mail`, `/api/agent-mail-webhook` |
| `app/api/agentmail/` | Console AgentMail status and sync | `/api/agentmail/status`, `/api/agentmail/sync` |
| `middleware.ts` | Basic-auth gate for the console | `/automation`, console APIs |
| `data/runtime/` | Console store seed | not served |

`next.config.mjs` rewrites `/` to `public/index.html` and redirects
`/automation.html` to `/automation`. The old automation page is retired.

## What is public

- The marketing pages and their assets.
- `public/automation-status.json`, a small snapshot of control coverage and
  reference-data currency. It contains no supplier or buyer names, prices,
  margins or correspondence.
- The site's `/api/*` endpoints, which back the public contact and AgentMail
  flows.

## What is protected

Everything under `/automation` and the two console API routes
(`/api/agentmail/status`, `/api/agentmail/sync`) require HTTP Basic
authentication. The console contains **no demonstration records**. Its
reference layer is real but public (GLEIF legal entities, World Bank and UNDP
notices, sanctions lists, FX); every operational collection and the audit
ledger are empty until a real record is created. It contains no bank details
and no real e-mail addresses. The console is gated by Basic auth, and the
repository is public.

If genuine confidential commercial data is ever loaded into `data/runtime/`, do
not commit it: keep the repository private (or move the data to private storage)
before publishing.

The default username is `waide`. The default password is stored only as a salted
SHA-256 digest in `middleware.ts`; the password itself is not in the repository.
Set `CONSOLE_USER` and `CONSOLE_PASSWORD` in the Vercel project environment to
override either value at runtime.

The committed store contains only real public reference data and empty
operational collections (see above), so the repository is public and the auth
gate is what protects the console. If real confidential commercial data is
added to `data/runtime/`, stop committing it and keep the repository private
instead.

## Publish a change

Deployment is continuous from GitHub to Vercel:

```bash
git add -A
git commit -m "Describe the change"
git push origin main
```

Vercel builds with `next build` and promotes the deployment. There is no
`dist/` staging step and no Netlify configuration.

## Publish the status snapshot

The public automation status is regenerated from the console's own controls and
reference data:

```bash
# in the app; needs data/real/manifest.json (npm run harvest)
npm run publish:site

# confirm what is already published
node scripts/publish-automation.mjs --check
```

`publish-automation.mjs` writes `public/automation-status.json` and refuses to
emit supplier or buyer names, e-mail addresses, prices or margins. It prints the
figures it wrote and fails rather than writing a partial file when the store or
manifest is missing.

## Runtime data

The deployment filesystem is read-only, so `lib/data/store.mjs` copies
`data/runtime/` into `WPOS_DATA_DIR` (or `/tmp/wpos-data` on Vercel) on first
use. Console writes work per instance but are ephemeral. Use `WPOS_DATA_DIR` to
point at persistent storage if durable writes are required.

## Checks run

- `next build` → all routes compile; console routes under `/automation`, site
  APIs under `/api/*`.
- Production server: `/` 200, `/index.html` 200, `/automation.html` 307 →
  `/automation`, `/automation` 401 without credentials and 200 with them.
- `GET /api/enquiry`, `/api/agent-mail`, `/api/agent-mail-webhook` → 405.
- `/api/agentmail/status` → 401 without credentials and 200 with them.
- `npm test` → 135/135, including tests that hold the snapshot to its allowlist
  and refuse an added key, an e-mail address and a real supplier name.
