/**
 * Deadline time zones.
 *
 * A tender deadline is only a fact once its zone is known. Two sources state
 * one ("1000 Hrs EAT", "(New York time)"); the World Bank feed does not, but
 * its notice text usually does. This module reads the zone out of the source
 * text and says where it came from, so a reader can tell an evidenced zone from
 * the buyer-country fallback.
 */

const ZONE_TOKENS = [
  { re: /\beast\s+africa(?:n)?\s+time\b/i, timeZone: "Africa/Nairobi", label: "East Africa Time" },
  { re: /\bEAT\b/, timeZone: "Africa/Nairobi", label: "EAT" },
  { re: /\bwest\s+africa(?:n)?\s+time\b/i, timeZone: "Africa/Lagos", label: "West Africa Time" },
  { re: /\bWAT\b/, timeZone: "Africa/Lagos", label: "WAT" },
  { re: /\bcentral\s+africa(?:n)?\s+time\b/i, timeZone: "Africa/Maputo", label: "Central Africa Time" },
  { re: /\bCAT\b/, timeZone: "Africa/Maputo", label: "CAT" },
  { re: /\bsouth\s+africa(?:n)?\s+standard\s+time\b/i, timeZone: "Africa/Johannesburg", label: "South Africa Standard Time" },
  { re: /\bSAST\b/, timeZone: "Africa/Johannesburg", label: "SAST" },
  { re: /\bnew\s+york\s+time\b/i, timeZone: "America/New_York", label: "New York time" },
  { re: /\bgeneva\s+time\b/i, timeZone: "Europe/Zurich", label: "Geneva time" },
  { re: /\bcopenhagen\s+time\b/i, timeZone: "Europe/Copenhagen", label: "Copenhagen time" },
  { re: /\bbrussels\s+time\b/i, timeZone: "Europe/Brussels", label: "Brussels time" },
  { re: /\bparis\s+time\b/i, timeZone: "Europe/Paris", label: "Paris time" },
  { re: /\bnairobi\s+time\b/i, timeZone: "Africa/Nairobi", label: "Nairobi time" },
  { re: /\blagos\s+time\b/i, timeZone: "Africa/Lagos", label: "Lagos time" },
  { re: /\bGMT\b/, timeZone: "UTC", label: "GMT" },
  { re: /\bUTC\b/, timeZone: "UTC", label: "UTC" },
];

/* The buyer country's civil time. Used only when the source states no zone, and
   always labelled as an assumption rather than an observation. */
export const BUYER_ZONES = {
  NG: "Africa/Lagos",
  KE: "Africa/Nairobi",
  GH: "Africa/Accra",
  UG: "Africa/Kampala",
  TZ: "Africa/Dar_es_Salaam",
  ZM: "Africa/Lusaka",
  RW: "Africa/Kigali",
  ZA: "Africa/Johannesburg",
  BW: "Africa/Gaborone",
  ET: "Africa/Addis_Ababa",
  EG: "Africa/Cairo",
};

export function buyerTimeZone(countryCode) {
  return BUYER_ZONES[String(countryCode || "").toUpperCase()] ?? "UTC";
}

function quote(text, index, length = 90) {
  const start = Math.max(0, index - 40);
  return String(text).slice(start, start + length).replace(/\s+/g, " ").trim();
}

/**
 * A notice that gives its local clock time and the same moment in GMT
 * ("10:00 am (8:00 am GMT)") has told us the offset exactly. Reading only the
 * "GMT" token there would move the deadline by the offset, so the pair wins.
 */
export function statedOffset(text) {
  const body = String(text || "");
  const pattern = /(\d{1,2})(?:[.:](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*\(\s*(\d{1,2})(?:[.:](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:GMT|UTC)\s*\)/i;
  const match = body.match(pattern);
  if (!match) return null;

  const minutes = (hour, minute, meridiem) => {
    let value = Number(hour) % 12;
    if (meridiem && meridiem.toLowerCase().startsWith("p")) value += 12;
    return value * 60 + Number(minute ?? 0);
  };

  const local = minutes(match[1], match[2], match[3]);
  const utc = minutes(match[4], match[5], match[6]);
  let offset = local - utc;
  if (offset > 720) offset -= 1440;
  if (offset < -720) offset += 1440;
  if (Math.abs(offset) > 840) return null;

  const sign = offset < 0 ? "-" : "+";
  const abs = Math.abs(offset);
  const label = sign + String(Math.floor(abs / 60)).padStart(2, "0") + ":" + String(abs % 60).padStart(2, "0");
  return { offset: label, evidence: quote(body, match.index) };
}

/** The zone a source text states, if it states one. */
export function statedTimeZone(text) {
  const body = String(text || "");
  if (!body) return null;
  for (const token of ZONE_TOKENS) {
    const match = body.match(token.re);
    if (match) {
      return { timeZone: token.timeZone, label: token.label, evidence: quote(body, match.index) };
    }
  }
  return null;
}

/**
 * Build the stored deadline for a notice.
 *
 * @param {object} input
 * @param {string} input.local    wall-clock "YYYY-MM-DDTHH:MM" as published
 * @param {string} [input.text]   source text that may name the zone
 * @param {string} [input.country] buyer country code, for the fallback
 * @param {boolean} [input.dateOnly] the source published a date but no time
 */
export function planDeadline({ local, text, country, dateOnly = false }) {
  if (!local) return null;

  /* An explicit local-vs-GMT pair fixes the instant; prefer it over any token. */
  const pair = statedOffset(text);
  if (pair) {
    return {
      local: local + pair.offset,
      timeZone: "UTC" + pair.offset,
      source: "notice text",
      evidence: pair.evidence,
      note:
        "The notice gives the local time and the same moment in GMT (" + pair.offset
        + "), so the deadline resolves to an exact instant: " + pair.evidence,
    };
  }

  const stated = statedTimeZone(text);

  if (stated) {
    return {
      local,
      timeZone: stated.timeZone,
      source: "notice text",
      evidence: stated.evidence,
      note:
        "Time zone taken from the notice text (" + stated.label + "): " + stated.evidence
        + (dateOnly ? " The source published a date but no time; 23:59 is used for ordering only." : ""),
    };
  }

  const fallback = buyerTimeZone(country);
  return {
    local,
    timeZone: fallback,
    source: "buyer country",
    evidence: null,
    note:
      "The source states no time zone. Read in the buyer country zone (" + fallback
      + ") as an assumption, not an observation; confirm on the notice before relying on it."
      + (dateOnly ? " The source published a date but no time; 23:59 is used for ordering only." : ""),
  };
}

/**
 * A deadline the source already published with a UTC offset (TED publishes
 * "+01:00"). The offset is appended to the wall clock so the engine resolves the
 * exact instant instead of assuming a zone.
 */
export function offsetDeadline(value) {
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?([+-]\d{2}:\d{2})?$/);
  if (!match) return null;
  const [, date, time, offset] = match;
  const clock = time || "23:59";
  return {
    local: date + "T" + clock + (offset || ""),
    timeZone: offset ? "UTC" + offset : "UTC",
    source: offset ? "source offset" : "source date",
    evidence: value,
    note: offset
      ? "The source publishes this deadline with its UTC offset (" + offset + "), so the instant is exact."
      : "The source publishes this deadline without an offset; 23:59 UTC is used for ordering only.",
  };
}
