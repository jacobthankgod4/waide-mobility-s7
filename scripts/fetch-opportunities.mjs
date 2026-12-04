/* Discover real, open procurement opportunities from public sources.

   The console's own audit (page 38) records that no live source connector
   existed and every opportunity was seeded. Three connectors now exist:

     worldbank  World Bank procurement notices API (open, JSON)
     ted        EU TED notices API v3 (open, JSON) - includes EU delegations
                buying in Nigeria, Kenya and the rest of the target markets
     undp       UNDP procurement notices (server-rendered search page)

   Two sources are deliberately not wired, and the reason is recorded on every
   run rather than hidden:

     UNGM       The public site is a browser application with no open notice
                feed; notice data is not in the HTML and there is no anonymous
                API. It needs a registered supplier account/API key.
     AfDB       afdb.org answers every anonymous request with a Cloudflare
                challenge, so no crawler can read its notices without a browser
                session that a scheduled job cannot hold.

   What the connectors will not do:
     - No value, buyer agency, currency or requirement is invented. Where a
       source publishes none, the record says so and the bid gate holds.
     - Nothing is promoted. Every record arrives at `discovered` with no
       supplier, no price model and no eligibility assessment.
     - The deadline is only treated as a fact when the source states its time
       zone; the World Bank feed does not, so its notice text is read for one
       (EAT, WAT, "local time (GMT 08:00)") and the buyer country is used, and
       labelled, only when the text is silent.

   Run: npm run fetch:opportunities -- [--limit 12] [--days 120] [--source=all]
                                        [--dry-run]
*/

import { loadStore, saveStore, record } from '../lib/data/store.mjs'
import { detectDuplicateNotice } from '../lib/engines/tender.mjs'
import { planDeadline, offsetDeadline } from '../lib/engines/deadline.mjs'

const UA = 'WaideProcurementOS/1.0 (opportunity discovery; contact sales@waidemobility.com)'
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const TIMEOUT_MS = 60_000

const WORLDBANK_API = 'https://search.worldbank.org/api/v2/procnotices'
const WORLDBANK_NOTICE = 'https://projects.worldbank.org/en/projects-operations/procurement-detail/'
const TED_API = 'https://api.ted.europa.eu/v3/notices/search'
const TED_NOTICE = 'https://ted.europa.eu/en/notice/'
const UNDP_SEARCH = 'https://procurement-notices.undp.org/search.cfm'
const UNDP_NOTICE = 'https://procurement-notices.undp.org/view_notice.cfm?notice_id='

/* Only markets this business operates in and the store profiles, so the country
   score keeps its meaning. */
const COUNTRIES = [
  { code: 'NG', name: 'Nigeria', iso3: 'NGA', timeZone: 'Africa/Lagos' },
  { code: 'KE', name: 'Kenya', iso3: 'KEN', timeZone: 'Africa/Nairobi' },
  { code: 'GH', name: 'Ghana', iso3: 'GHA', timeZone: 'Africa/Accra' },
  { code: 'UG', name: 'Uganda', iso3: 'UGA', timeZone: 'Africa/Kampala' },
  { code: 'TZ', name: 'Tanzania', iso3: 'TZA', timeZone: 'Africa/Dar_es_Salaam' },
  { code: 'ZM', name: 'Zambia', iso3: 'ZMB', timeZone: 'Africa/Lusaka' },
  { code: 'RW', name: 'Rwanda', iso3: 'RWA', timeZone: 'Africa/Kigali' },
  { code: 'ZA', name: 'South Africa', iso3: 'ZAF', timeZone: 'Africa/Johannesburg' },
  { code: 'BW', name: 'Botswana', iso3: 'BWA', timeZone: 'Africa/Gaborone' },
]

const SECTORS = [
  { code: 'A3', terms: ['wheelchair', 'orthop', 'orthotic', 'prosthe', 'calliper', 'caliper', 'mobility aid', 'assistive', 'crutch', 'walking frame'] },
  { code: 'A2', terms: ['medical', 'surgic', 'hospital', 'clinic', 'diagnostic', 'ultrasound', 'x-ray', 'xray', 'cold chain', 'ambulance', 'sterili', 'pharmac', 'vaccine', 'syringe', 'therapeutic', 'dental'] },
  { code: 'A1', terms: ['gis', 'geospatial', 'digital twin', 'remote sensing', 'spatial data'] },
  { code: 'A4', terms: ['mining', 'mine ', 'ore handling', 'conveyor'] },
  { code: 'B1', terms: ['construction', 'rehabilitation of', 'civil works', 'road works', 'borehole'] },
]

const EXCLUDED = [
  'pharmaceutic', 'drug', 'narcotic', 'precursor', 'controlled substance',
  'explosive', 'radioactive', 'ammunition', 'weapon', 'defence', 'defense',
  'military', 'dual-use', 'dual use',
]

const RANK = { A3: 0, A2: 1, A1: 2, A4: 3, B1: 4 }
const ID_PREFIX = { worldbank: 'WB', ted: 'TED', undp: 'UNDP' }
const NOT_GOODS = /consultant|individual contractor|internship|volunteer|temporary appointment|roster/i
const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' }

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith('--' + name + '='))
  return hit ? hit.slice(name.length + 3) : fallback
}

const LIMIT = Number(arg('limit', '12'))
const DAYS = Number(arg('days', '120'))
const SOURCE = arg('source', 'all')
const DRY_RUN = process.argv.includes('--dry-run')

const counts = { fetched: 0, classified: 0, open: 0, created: 0, updated: 0, duplicates: 0, skipped: 0 }
const sourceState = {}

function log(message) {
  process.stdout.write(message + '\n')
}

async function fetchText(url, { label, method = 'GET', body, headers = {} } = {}) {
  let lastError = null
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        method,
        body,
        redirect: 'follow',
        headers: { 'user-agent': BROWSER_UA, accept: '*/*', ...headers },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      return await response.text()
    } catch (error) {
      lastError = error
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
    }
  }
  throw new Error(label + ': ' + (lastError && lastError.message))
}

/* Short acronyms such as "ppe" and "gis" must match whole words, otherwise
   "equipped" or "logistics" would file a school building as medical supplies. */
function mentions(text, term) {
  if (term.length > 4) return text.includes(term)
  return new RegExp('\\b' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(text)
}

function sectorFor(text) {
  const lower = String(text || '').toLowerCase()
  if (EXCLUDED.some((term) => mentions(lower, term))) return { code: null, excluded: true }
  const sector = SECTORS.find((s) => s.terms.some((term) => mentions(lower, term)))
  return { code: sector ? sector.code : null, excluded: false }
}

function countryByIso3(iso3) {
  return COUNTRIES.find((c) => c.iso3 === String(iso3 || '').toUpperCase()) ?? null
}

function countryByName(name) {
  const text = String(name || '').toLowerCase()
  return COUNTRIES.find((c) => text === c.name.toLowerCase() || text.startsWith(c.name.toLowerCase())) ?? null
}

/* ------------------------------------------------------------- World Bank */

async function worldbankCandidates(since) {
  const terms = SECTORS.flatMap((s) => s.terms.slice(0, 4)).join(' OR ')
  const out = []
  for (const country of COUNTRIES) {
    for (const qterm of [terms, null]) {
      const params = new URLSearchParams({ format: 'json', rows: '100', notice_type: 'Invitation for Bids', project_ctry_name: country.name, strdate: since })
      if (qterm) params.set('qterm', qterm)
      let payload
      try {
        payload = JSON.parse(await fetchText(WORLDBANK_API + '?' + params.toString(), { label: 'World Bank ' + country.name }))
      } catch (error) {
        log('  World Bank ' + country.name + ' failed: ' + error.message)
        continue
      }
      const rows = Array.isArray(payload.procnotices) ? payload.procnotices : []
      counts.fetched += rows.length
      for (const notice of rows) {
        if (!notice.id || !notice.bid_description) continue
        if (notice.notice_status && notice.notice_status !== 'Published') continue
        const mapped = countryByName(notice.project_ctry_name)
        if (!mapped || mapped.code !== country.code) continue
        const text = String(notice.notice_text || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ')
        out.push({
          sourceKey: 'worldbank',
          sourceName: 'World Bank Procurement Notices',
          dataset: WORLDBANK_API,
          externalId: notice.id,
          url: WORLDBANK_NOTICE + notice.id,
          reference: notice.bid_reference_no || notice.id,
          title: String(notice.bid_description).trim(),
          buyer: String(notice.project_name || 'World Bank project ' + notice.project_id).trim(),
          buyerNote: 'The feed publishes the World Bank project, not the executing agency.',
          country: mapped,
          text,
          submissionMethod: notice.procurement_method_name || notice.notice_type || 'Not stated in feed',
          deadline: notice.submission_deadline_date
            ? planDeadline({
                local: String(notice.submission_deadline_date).slice(0, 10) + 'T' + String(notice.submission_deadline_time || '23:59').slice(0, 5),
                text,
                country: mapped.code,
              })
            : null,
          extra: { projectId: notice.project_id ?? null, publishedAt: notice.noticedate ?? null },
        })
      }
    }
  }
  return out
}

/* -------------------------------------------------------------------- TED */

async function tedCandidates(since) {
  const iso3 = COUNTRIES.map((c) => c.iso3)
  /* Search on the closing date, not the publication date: an EU delegation
     notice published months ago can still be open today. */
  const query = 'deadline-receipt-tender-date-lot>=' + new Date().toISOString().slice(0, 10).replace(/-/g, '')
    + ' AND (' + iso3.map((c) => 'organisation-country-buyer=' + c).join(' OR ') + ')'
  const body = JSON.stringify({
    query,
    fields: ['publication-number', 'notice-title', 'publication-date', 'deadline-receipt-tender-date-lot', 'organisation-country-buyer', 'buyer-name'],
    limit: 100,
  })
  const payload = JSON.parse(await fetchText(TED_API, {
    label: 'TED search',
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
  }))
  const notices = Array.isArray(payload.notices) ? payload.notices : []
  counts.fetched += notices.length

  const out = []
  for (const notice of notices) {
    const publication = notice['publication-number']
    const countryCode = (notice['organisation-country-buyer'] || [])[0]
    const country = countryByIso3(countryCode)
    if (!publication || !country) continue
    const titleField = notice['notice-title'] ?? {}
    const title = titleField.eng?.[0] ?? titleField.mul?.[0] ?? Object.values(titleField).flat().find(Boolean) ?? null
    if (!title) continue
    const deadlineRaw = [].concat(notice['deadline-receipt-tender-date-lot'] ?? [])[0] ?? null
    out.push({
      sourceKey: 'ted',
      sourceName: 'EU TED',
      dataset: TED_API,
      externalId: publication,
      url: TED_NOTICE + publication,
      reference: publication,
      title: String(title).trim(),
      buyer: String(notice['buyer-name']?.eng?.[0] ?? 'Buyer not named in the search result'),
      buyerNote: null,
      country,
      text: String(title),
      submissionMethod: 'Per TED notice',
      deadline: deadlineRaw ? offsetDeadline(String(deadlineRaw)) : null,
      extra: { publishedAt: notice['publication-date'] ?? null },
    })
  }
  return out
}

/* ------------------------------------------------------------------- UNDP */

function undpDeadline(dateText, timeText, zoneText, country) {
  const [, dd, mon, yy] = dateText.match(/^(\d{2})-(\w{3})-(\d{2})$/) ?? []
  if (!dd) return null
  const month = MONTHS[String(mon).toLowerCase()]
  const clock = String(timeText).match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i)
  if (!month || !clock) return null
  let hour = Number(clock[1]) % 12
  if (clock[3].toUpperCase() === 'PM') hour += 12
  const local = '20' + yy + '-' + month + '-' + dd + 'T' + String(hour).padStart(2, '0') + ':' + clock[2]
  return planDeadline({ local, text: zoneText, country: country.code })
}

function stripTags(value) {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/* One cell of a UNDP result row, addressed by its own visible label. Parsing the
   row markup rather than the flattened page text stops one notice's title
   swallowing the next notice's body. */
function undpCell(rowHtml, label) {
  const pattern = new RegExp(
    'class="vacanciesTable__cell__label"[^>]*>\\s*' + label + '\\s*<\\/div>\\s*<[^>]+>([\\s\\S]*?)<\\/',
    'i',
  )
  const match = rowHtml.match(pattern)
  return match ? stripTags(match[1].replace(/<br\s*\/?>/gi, ' ')) : null
}

async function undpCandidates() {
  const html = await fetchText(UNDP_SEARCH, { label: 'UNDP search' })
  const rows = [...html.matchAll(/<a href="([^"]+)" class="vacanciesTable[^"]*vacanciesTable__row"([\s\S]*?)<\/a>/g)]
  const out = []

  for (const [, href, rowHtml] of rows) {
    const title = undpCell(rowHtml, 'Title')
    const reference = undpCell(rowHtml, 'Ref No')
    const office = undpCell(rowHtml, 'UNDP Office/Country')
    const process = undpCell(rowHtml, 'Process')
    const deadlineCell = undpCell(rowHtml, 'Deadline')
    const posted = undpCell(rowHtml, 'Posted')
    if (!title || !reference || !deadlineCell) continue

    const iso3 = reference.split('-')[1]
    const country = countryByIso3(iso3) ?? countryByName(String(office || '').split('/')[1])
    if (!country) continue
    /* Consultants and staff posts are not procurement of goods or works, so
       they are left out rather than filed under a product sector. */
    if (NOT_GOODS.test(title) || NOT_GOODS.test(process || '')) continue

    const parsed = deadlineCell.match(/^(\d{2}-\w{3}-\d{2})\s+(\d{1,2}:\d{2}\s*[AP]M)\s*\(([^)]{2,60})\)/i)
    if (!parsed) continue
    const [, dateText, timeText, zoneText] = parsed
    const deadline = undpDeadline(dateText, timeText, zoneText, country)
    if (!deadline) continue

    counts.fetched += 1
    /* Every search row links through view_negotiation.cfm; that is the official
       record page, so it is used as the source URL. */
    const noticeId = (href.match(/notice_id=(\d+)/) || [])[1]
    out.push({
      sourceKey: 'undp',
      sourceName: 'UNDP Procurement Notices',
      dataset: UNDP_SEARCH,
      externalId: reference,
      url: noticeId ? UNDP_NOTICE + noticeId : 'https://procurement-notices.undp.org/' + href.replace(/^\//, ''),
      reference,
      title,
      buyer: 'UNDP ' + country.name + ' (' + String(office || '').trim() + ')',
      buyerNote: null,
      country,
      text: title,
      submissionMethod: process || 'Per UNDP notice',
      deadline,
      extra: { office: String(office || '').trim(), postedAt: posted },
    })
  }
  return out
}

/* ------------------------------------------------------------ to a record */

function toOpportunity(candidate, retrievedAt) {
  const sector = sectorFor(candidate.title)
  const prefix = ID_PREFIX[candidate.sourceKey] ?? candidate.sourceKey.toUpperCase()
  const slug = String(candidate.externalId).replace(new RegExp('^' + prefix + '-', 'i'), '').replace(/[^A-Za-z0-9-]/g, '-')
  const id = 'OPP-' + prefix + '-' + slug
  return {
    id,
    reference: candidate.reference,
    title: candidate.title,
    buyer: candidate.buyer,
    buyerCountry: candidate.country.code,
    sectorCode: sector.code,
    currency: 'unstated',
    estimatedValue: null,
    stage: 'discovered',
    source: {
      name: candidate.sourceName,
      type: candidate.sourceKey === 'undp' ? 'portal' : 'api',
      level: 1,
      url: candidate.url,
      dataset: candidate.dataset,
      externalId: String(candidate.externalId),
      retrievedAt,
      ...candidate.extra,
    },
    deadline: candidate.deadline,
    deadlineNote: candidate.deadline ? candidate.deadline.note : 'No deadline published in the source.',
    submissionMethod: candidate.submissionMethod,
    incoterm: { rule: 'unstated', namedPlace: '', version: '' },
    links: { supplierIds: [], documentIds: [] },
    products: [],
    eligibility: [],
    amendments: [],
    requirements: [
      {
        code: 'R1',
        text: 'The notice document has not been read yet, so its mandatory requirements are unknown. Copy them out of the notice before any bid decision.',
        mandatory: true,
        type: 'mandatory',
        status: 'missing',
        evidence: null,
        sourcePage: null,
      },
    ],
    jurisdictions: { incorporation: 'NG', buyer: candidate.country.code, ifinanced: candidate.sourceKey !== 'ted', crossBorderPayment: true },
    notes:
      'Imported from ' + candidate.sourceName + ' as a published open notice. '
      + 'No value, buyer agency, currency or requirement has been inferred: check the notice. '
      + (candidate.buyerNote ? candidate.buyerNote + ' ' : '')
      + 'The record is at discovered, with no supplier, no price model and no eligibility assessment.',
  }
}

async function main() {
  const store = loadStore()
  const retrievedAt = new Date().toISOString()
  const since = new Date(Date.now() - DAYS * 86400000).toISOString()

  const runners = {
    worldbank: () => worldbankCandidates(since.slice(0, 10)),
    ted: () => tedCandidates(since.slice(0, 10)),
    undp: () => undpCandidates(),
  }
  const chosenSources = SOURCE === 'all' ? Object.keys(runners) : SOURCE.split(',')
  const pool = new Map()

  for (const key of chosenSources) {
    if (!runners[key]) {
      log('unknown source: ' + key)
      continue
    }
    try {
      const candidates = await runners[key]()
      let kept = 0
      for (const candidate of candidates) {
        if (pool.has(key + ':' + candidate.externalId)) continue
        if (!candidate.deadline) { counts.skipped += 1; continue }
        /* Classify on the notice's own title. The full body of a World Bank
           notice often mentions the sector of a different component, which
           would file a school build under medical supplies. */
        const sector = sectorFor(candidate.title)
        if (sector.excluded || !sector.code) { counts.skipped += 1; continue }
        counts.classified += 1
        const closes = new Date(candidate.deadline.local).getTime()
        if (Number.isNaN(closes) || closes <= Date.now()) { counts.skipped += 1; continue }
        counts.open += 1
        kept += 1
        pool.set(key + ':' + candidate.externalId, { candidate, closes })
      }
      sourceState[key] = { ok: true, candidates: candidates.length, kept }
      log('  ' + key + ': ' + candidates.length + ' notices read, ' + kept + ' open and in a line of business')
    } catch (error) {
      sourceState[key] = { ok: false, error: error.message }
      log('  ' + key + ' FAILED: ' + error.message)
    }
  }

  const ranked = [...pool.values()]
    .map((entry) => ({ record: toOpportunity(entry.candidate, retrievedAt), closes: entry.closes }))
    .sort((a, b) => (RANK[a.record.sectorCode] - RANK[b.record.sectorCode]) || (a.closes - b.closes))

  const knownIds = new Set(store.opportunities.map((o) => o.id))
  const added = []

  /* Refresh every notice already held, even when it falls outside today's
     shortlist, so a corrected deadline or zone reaches the whole store. A stage
     a human moved is never reset. */
  for (const entry of ranked) {
    const record = entry.record
    const existing = store.opportunities.find(
      (o) => o.id === record.id || (o.source?.externalId && o.source.externalId === record.source.externalId),
    )
    if (!existing) continue
    /* An id derived differently by an older build is migrated, not duplicated. */
    if (existing.id !== record.id) {
      existing.previousIds = [...(existing.previousIds ?? []), existing.id]
      existing.id = record.id
      log('  renamed    ' + existing.previousIds.at(-1) + ' -> ' + record.id)
    }
    existing.title = record.title
    existing.deadline = record.deadline
    existing.deadlineNote = record.deadlineNote
    existing.source = { ...existing.source, ...record.source }
    counts.updated += 1
  }

  /* Records imported before the zone was read carry no zone provenance. They
     were computed on the buyer-country assumption, so they are labelled that
     way rather than left looking evidenced. */
  for (const existing of store.opportunities) {
    if (!existing.deadline || existing.deadline.source) continue
    existing.deadline = { ...existing.deadline, source: 'buyer country' }
    existing.deadlineNote = existing.deadlineNote
      ?? 'The source states no time zone. Read in the buyer country zone as an assumption; confirm on the notice.'
    counts.updated += 1
  }
  if (counts.updated) log('  refreshed ' + counts.updated + ' existing notice(s) with current deadlines')

  for (const entry of ranked) {
    if (added.length >= LIMIT) break
    const candidate = entry.record
    if (knownIds.has(candidate.id)) continue

    const duplicate = store.opportunities
      .map((o) => detectDuplicateNotice(
        { reference: candidate.reference, buyer: candidate.buyer, title: candidate.title, deadline: candidate.deadline.local },
        { reference: o.reference, buyer: o.buyer, title: o.title, deadline: o.deadline?.local },
      ))
      .find((result) => result.duplicate)

    if (duplicate) {
      counts.duplicates += 1
      log('  duplicate  ' + candidate.reference + ' — ' + duplicate.reason)
      continue
    }

    store.opportunities.push(candidate)
    knownIds.add(candidate.id)
    added.push(candidate)
    counts.created += 1
    log('  discovered ' + candidate.reference + ' [' + candidate.sectorCode + ' ' + candidate.buyerCountry + '] ' + candidate.deadline.timeZone + ' — ' + candidate.title.slice(0, 55))
  }

  store.meta = {
    ...(store.meta ?? {}),
    opportunityFeed: {
      retrievedAt,
      lookbackDays: DAYS,
      countries: COUNTRIES.map((c) => c.code),
      sources: {
        worldbank: { name: 'World Bank Procurement Notices API', dataset: WORLDBANK_API, ...sourceState.worldbank },
        ted: { name: 'EU TED API v3', dataset: TED_API, ...sourceState.ted },
        undp: { name: 'UNDP Procurement Notices', dataset: UNDP_SEARCH, ...sourceState.undp },
      },
      blocked: {
        ungm: 'Public site is a browser application with no anonymous notice feed or API; needs a registered supplier account.',
        afdb: 'afdb.org returns a Cloudflare challenge to every anonymous request, so no scheduled crawler can read it.',
      },
      fetched: counts.fetched,
      classified: counts.classified,
      open: counts.open,
      created: counts.created,
      updated: counts.updated,
      duplicates: counts.duplicates,
      skipped: counts.skipped,
      note: 'Real published notices. Values, buyer agencies and requirements are not inferred. Deadlines carry the zone the source states, or say the buyer country was assumed.',
    },
  }

  log('')
  for (const [key, state] of Object.entries(sourceState)) {
    log((key + '                  ').slice(0, 18) + (state.ok ? 'ok' : 'FAILED ' + state.error))
  }
  log('notices fetched    ' + counts.fetched)
  log('in a line of business ' + counts.classified)
  log('still open         ' + counts.open)
  log('discovered         ' + counts.created)
  log('refreshed          ' + counts.updated)
  log('duplicates refused ' + counts.duplicates)
  log('skipped            ' + counts.skipped)
  log('store opportunities ' + store.opportunities.length)

  if (DRY_RUN) {
    log('\nDry run: nothing written.')
    return
  }

  saveStore(store)
  for (const opportunity of added) {
    record({
      actor: 'AI Procurement Agent',
      actorType: 'agent',
      action: 'opportunity.discovered',
      subject: opportunity.id,
      policyDecision: 'autonomous monitoring',
      evidence: opportunity.source.dataset + ' · ' + opportunity.source.url,
      result: 'Published notice ingested as discovered; no eligibility assumed.',
    })
  }
  log('ledger events appended ' + added.length)
}

main().catch((error) => {
  process.stderr.write('Opportunity fetch failed: ' + error.message + '\n')
  process.exit(1)
})
