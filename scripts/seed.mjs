#!/usr/bin/env node
/**
 * Initialise an empty store.
 *
 * This no longer writes demonstration records. Real suppliers and
 * opportunities come from `npm run realize` (GLEIF) and
 * `npm run fetch:opportunities` (World Bank / UNDP).
 *
 * The committed `data/runtime/store.json` is the normal source of truth, so
 * this script refuses to overwrite an existing store unless `--force` is
 * passed. That prevents an accidental `npm run seed` from deleting real
 * reference data.
 */
import fs from "node:fs";
import path from "node:path";
import { buildEmptyStore } from "../lib/data/seed.mjs";

const dir = path.join(process.cwd(), "data", "runtime");
const storePath = path.join(dir, "store.json");
const ledgerPath = path.join(dir, "ledger.json");
const force = process.argv.includes("--force");

if (fs.existsSync(storePath) && !force) {
  console.error(
    `Refusing to overwrite ${path.relative(process.cwd(), storePath)}.\n` +
      "The committed store may contain real GLEIF suppliers and World Bank/UNDP notices.\n" +
      "Run `npm run seed -- --force` only if you intend to replace it with an empty store.",
  );
  process.exit(1);
}

fs.mkdirSync(dir, { recursive: true });

const seed = buildEmptyStore();
fs.writeFileSync(storePath, JSON.stringify(seed, null, 2), "utf8");
fs.writeFileSync(ledgerPath, JSON.stringify(seed.ledger, null, 2), "utf8");

console.log(
  `initialised an empty store: ${seed.opportunities.length} opportunities, ` +
    `${seed.suppliers.length} suppliers, ${seed.documents.length} documents, ` +
    `${seed.ledger.length} audit events`,
);
