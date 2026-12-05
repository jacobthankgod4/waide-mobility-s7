/**
 * Seed aggregators.
 *
 * `buildEmptyStore()` is the runtime default: it creates the company profile,
 * policy, users, sectors and country profiles with every operational and
 * reference collection empty. No demonstration records exist in this build.
 *
 * `buildSeed()` remains only as a synthetic fixture for the engine tests and
 * the optional local write-path verifier. It is never used by the runtime
 * store fallback or by `npm run seed`.
 */

import { clock, policy, legalEntity, users, sectors, countries } from "./seed-identity.mjs";
import { suppliers, documents } from "./seed-market.mjs";
import { opportunities, bidModels } from "./seed-opportunities.mjs";
import {
  contracts,
  purchaseOrders,
  shipments,
  invoices,
  payments,
  approvals,
  communications,
  screenings,
  conflicts,
  exceptions,
  notificationChannels,
  auditSeeds,
} from "./seed-operations.mjs";
import { appendEvent } from "../engines/ledger.mjs";

const EMPTY_COLLECTIONS = {
  suppliers: [],
  documents: [],
  opportunities: [],
  bidModels: [],
  contracts: [],
  purchaseOrders: [],
  shipments: [],
  invoices: [],
  payments: [],
  approvals: [],
  communications: [],
  screenings: [],
  conflicts: [],
  exceptions: [],
  notificationChannels: [],
};

const DEFAULT_SETTINGS = {
  startingCash: 240000,
  approvedFacility: 350000,
  costOfCapitalPct: 14,
  dualApprovalThreshold: 250000,
  currency: "USD",
};

/**
 * A clean store with no demonstration or operational records.
 *
 * Real GLEIF suppliers and real World Bank/UNDP notices are imported by
 * `npm run realize` and `npm run fetch:opportunities`; they are not invented
 * here. When this function is used as a fallback the console therefore shows an
 * empty pipeline rather than fabricated activity.
 */
export function buildEmptyStore() {
  const c = clock();

  return {
    meta: {
      version: "1.0.0",
      dataset: "empty",
      seededAt: new Date().toISOString(),
      disclaimer:
        "No demonstration records. Suppliers and opportunities are imported from real public registries and notice feeds; operational collections stay empty until real records are created.",
    },
    policy: policy(),
    legalEntity: legalEntity(),
    users: users(),
    sectors: sectors(),
    countries: countries(c),
    ...structuredClone(EMPTY_COLLECTIONS),
    settings: { ...DEFAULT_SETTINGS },
    ledger: [],
  };
}

/** Synthetic test fixture. Not used by the running console. */
export function buildSeed() {
  const c = clock();

  const ledger = [];
  for (const seed of auditSeeds(c)) {
    appendEvent(ledger, { ...seed, ts: c.at(-1, 2) });
  }

  return {
    meta: {
      version: "1.0.0",
      dataset: "synthetic-demonstration",
      seededAt: new Date().toISOString(),
      disclaimer:
        "All companies, people, amounts, certificates and screening entries in this build are fabricated. Nothing here is a real supplier, approval, licence or market rate.",
    },
    policy: policy(),
    legalEntity: legalEntity(),
    users: users(),
    sectors: sectors(),
    countries: countries(c),
    suppliers: suppliers(c),
    documents: documents(c),
    opportunities: opportunities(c),
    bidModels: bidModels(c),
    contracts: contracts(c),
    purchaseOrders: purchaseOrders(c),
    shipments: shipments(c),
    invoices: invoices(c),
    payments: payments(c),
    approvals: approvals(c),
    communications: communications(c),
    screenings: screenings(c),
    conflicts: conflicts(c),
    exceptions: exceptions(c),
    notificationChannels: notificationChannels(c),
    settings: {
      startingCash: 240000,
      approvedFacility: 350000,
      costOfCapitalPct: 14,
      dualApprovalThreshold: 250000,
      currency: "USD",
    },
    ledger,
  };
}
