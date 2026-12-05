#!/usr/bin/env node
/**
 * Remove every demonstration record from the runtime store.
 *
 * The store is assembled in two stages:
 *   1. `npm run realize` imports real GLEIF legal entities and screens them
 *      against the real OFAC/UN lists;
 *   2. `npm run fetch:opportunities` imports real World Bank and UNDP notices.
 *
 * Older builds also merged a synthetic click-through dataset (invented
 * suppliers, contracts, payments, correspondence, documents, screenings and
 * audit events, plus six fixture opportunities). This script keeps only the
 * real reference data and empties every operational collection, so the console
 * shows real notices and real registry entities with no fabricated activity.
 *
 * It is idempotent: running it on an already-clean store changes nothing.
 */

import fs from "node:fs";
import path from "node:path";

const REAL_OPPORTUNITY_SOURCES = new Set([
  "World Bank Procurement Notices",
  "UNDP Procurement Notices",
]);

/* Collections that only ever held fabricated operational records. */
const OPERATIONAL_COLLECTIONS = [
  "documents",
  "bidModels",
  "contracts",
  "purchaseOrders",
  "shipments",
  "invoices",
  "payments",
  "approvals",
  "communications",
  "screenings",
  "conflicts",
  "exceptions",
  "notificationChannels",
];

const dir = path.join(process.cwd(), "data", "runtime");
const storePath = path.join(dir, "store.json");
const ledgerPath = path.join(dir, "ledger.json");

const before = JSON.parse(fs.readFileSync(storePath, "utf8"));

const opportunities = (before.opportunities ?? []).filter((opportunity) =>
  REAL_OPPORTUNITY_SOURCES.has(opportunity.source?.name),
);
const suppliers = (before.suppliers ?? []).filter((supplier) => Boolean(supplier.lei));

const store = { ...before };
store.opportunities = opportunities;
store.suppliers = suppliers;
for (const key of OPERATIONAL_COLLECTIONS) store[key] = [];
store.ledger = [];

store.meta = {
  ...before.meta,
  dataset: "real-reference-data",
  cleanedAt: new Date().toISOString(),
  disclaimer:
    "No demonstration records. Suppliers are real GLEIF legal entities; opportunities are real World Bank and UNDP procurement notices. Contracts, approvals, payments, correspondence, documents, screenings, exceptions and audit events are empty until real operational records are created.",
  referenceData: {
    ...before.meta?.referenceData,
    suppliers: {
      ...before.meta?.referenceData?.suppliers,
      count: suppliers.length,
    },
  },
  opportunityFeed: {
    ...before.meta?.opportunityFeed,
    open: opportunities.length,
    note:
      "Real published notices only. Values, buyer agencies and requirements are not inferred. Deadlines carry the zone the source states, or say the buyer country was assumed.",
  },
};

fs.writeFileSync(storePath, JSON.stringify(store, null, 2), "utf8");
fs.writeFileSync(ledgerPath, JSON.stringify([], null, 2), "utf8");

const removedDocs = (before.documents ?? []).length;
console.log(`opportunities  ${before.opportunities?.length ?? 0} -> ${store.opportunities.length} (real World Bank/UNDP notices)`);
console.log(`suppliers      ${before.suppliers?.length ?? 0} -> ${store.suppliers.length} (real GLEIF entities)`);
console.log(`documents      ${removedDocs} -> 0`);
console.log(`contracts      ${before.contracts?.length ?? 0} -> 0`);
console.log(`approvals      ${before.approvals?.length ?? 0} -> 0`);
console.log(`audit events   ${before.ledger?.length ?? 0} -> 0`);
console.log("Demo records removed.");
