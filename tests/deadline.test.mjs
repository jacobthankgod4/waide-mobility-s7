/**
 * Deadline time zones.
 *
 * A tender deadline is only a fact once its zone is known. These tests hold the
 * reader to what the source actually said: an evidenced zone resolves to an
 * exact instant, an unstated zone is labelled as the buyer-country assumption,
 * and a notice that gives both its local clock and GMT is read from the pair
 * rather than from the word "GMT".
 */

import test from "node:test";
import assert from "node:assert/strict";

import { statedTimeZone, statedOffset, planDeadline, offsetDeadline, buyerTimeZone } from "../lib/engines/deadline.mjs";
import { resolveDeadline } from "../lib/engines/tender.mjs";

test("reads the zone a World Bank notice states", () => {
  const kenya = statedTimeZone("Bids must be delivered on or before 1000Hrs EAT January 11, 2027.");
  assert.equal(kenya.timeZone, "Africa/Nairobi");
  assert.match(kenya.evidence, /EAT/);

  const undp = statedTimeZone("Deadline 14-Dec-26 05:00 PM (New York time)");
  assert.equal(undp.timeZone, "America/New_York");
});

test("a local clock paired with GMT fixes the offset", () => {
  const pair = statedOffset("on or before 29 December 2026 at 10:00 am (8:00 am GMT).");
  assert.equal(pair.offset, "+02:00");

  const plan = planDeadline({ local: "2026-12-29T10:00", text: "at 10:00 am (8:00 am GMT)", country: "RW" });
  assert.equal(plan.source, "notice text");
  assert.equal(plan.local, "2026-12-29T10:00+02:00");
  assert.equal(new Date(plan.local).toISOString(), "2026-12-29T08:00:00.000Z");
});

test("'local time' with no zone falls back to the buyer country and says so", () => {
  const plan = planDeadline({ local: "2026-12-22T12:00", text: "not later than 12:00 p.m. local time", country: "NG" });
  assert.equal(plan.source, "buyer country");
  assert.equal(plan.timeZone, "Africa/Lagos");
  assert.match(plan.note, /assumption/);
  assert.equal(plan.evidence, null);
});

test("an unstated zone is resolved into a concrete instant, labelled as inferred", () => {
  const plan = planDeadline({ local: "2026-12-22T12:00", text: "no zone here", country: "NG" });
  const resolved = resolveDeadline(plan.local, plan.timeZone, new Date("2026-12-01T00:00:00Z"));
  assert.equal(resolved.utc, "2026-12-22T11:00:00.000Z");
  assert.equal(resolved.expired, false);
});

test("a source-published offset is used as-is", () => {
  const plan = offsetDeadline("2026-11-27+03:00");
  assert.equal(plan.timeZone, "UTC+03:00");
  assert.equal(plan.source, "source offset");
  assert.equal(new Date(plan.local).toISOString(), "2026-11-27T20:59:00.000Z");
});

test("every target market has a civil time zone", () => {
  for (const code of ["NG", "KE", "GH", "UG", "TZ", "ZM", "RW", "ZA", "BW"]) {
    assert.match(buyerTimeZone(code), /^Africa\//, code + " must map to an African zone");
  }
});
