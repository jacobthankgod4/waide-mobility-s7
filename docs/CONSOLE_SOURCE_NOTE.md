# The procurement console inside the Waide Mobility app

This repository contains both the Waide Mobility marketing site and the Waide
Procurement OS (WPOS) console. They are one Next.js application:

- the marketing pages are hand-written HTML in `public/`, served at `/` and the
  other root paths;
- the console routes live under `app/automation/` and are served at
  `/automation`;
- the site's `/api/*` endpoints live in `pages/api/`.

The console is deployed. It replaced the old `automation.html` page and sits
behind HTTP Basic authentication (see `middleware.ts`).

## Access

`middleware.ts` gates `/automation`, `/automation/:path*`,
`/api/agentmail/status` and `/api/agentmail/sync`. The default username is
`waide`; the default password is stored only as a salted SHA-256 digest in
`middleware.ts`. Set `CONSOLE_USER` and `CONSOLE_PASSWORD` in the Vercel project
environment to override either value without changing code.

The site's enquiry and AgentMail endpoints are not gated; they serve the public
contact flow and verify AgentMail webhook signatures themselves.

## What is committed, and what is not

Committed: application routes and components, engine modules, scripts, tests,
documentation, sample tender documents, the package manifests, and the console's
runtime seed in `data/runtime/`.

Not committed:

| Path | Why | How to restore |
| --- | --- | --- |
| `data/real/` | Harvested sanctions, LEI entity, FX and country-risk data (8 MB), plus real legal entity names | `npm run harvest` |
| `.env.local`, `.tools/` | Credentials and a portable Node runtime | `.env.example`, any Node 22 |

`data/samples/` stays because `tests/extraction.test.mjs` reads those tenders.

`data/runtime/` is committed deliberately: it is the snapshot the deployment
copies into writable storage on first use. It contains **no demonstration
records**. The reference layer is real but public: 41 GLEIF legal-entity
records, 20 World Bank and UNDP procurement notices, OFAC/UN sanctions lists
and published FX rates. Every operational collection — contracts, purchase
orders, shipments, invoices, payments, approvals, correspondence, documents,
screenings, conflicts, exceptions and the audit ledger — is empty until a real
record is created. The file contains no bank details and no real e-mail
addresses.

The repository is therefore public, and the console is protected by the Basic
auth gate rather than by repository visibility. If genuine confidential
commercial data is ever loaded into `data/runtime/`, remove that file from the
repository and serve it from private storage instead.

## Runtime store

On Vercel the deployment filesystem is read-only. `lib/data/store.mjs` copies
`data/runtime/` into `WPOS_DATA_DIR`, or `/tmp/wpos-data` when `WPOS_DATA_DIR`
is unset, on first use. Console writes therefore work per instance but are
ephemeral and are not shared between instances. Point `WPOS_DATA_DIR` at
persistent storage if durable writes are required.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000/ and http://localhost:3000/automation
```

`npm test` needs `npm run harvest` first, because the sanctions screening tests
read `data/real/sanctions.json`.

## The public status snapshot

`scripts/publish-automation.mjs` writes `public/automation-status.json` and reads
only control coverage and reference-data currency — gate checks, capabilities,
intents, sanctions and registry counts, FX as-of. It refuses to emit supplier or
buyer names and e-mail addresses. The marketing automation page may read that
snapshot; the console itself does not depend on it.
