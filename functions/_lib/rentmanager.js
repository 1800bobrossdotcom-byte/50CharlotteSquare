/* =============================================================================
   Rent Manager — the open units at Charlotte Square, read from Evolution24's
   Rent Manager through its Web API (WAPI12), so the site lists what is
   actually available instead of "Pricing on request".

   Read only, and only unit details: the unit's number, bedrooms, baths, size,
   rent and when it is available. Nothing about a resident, a lease or a
   payment is asked for, kept or shown.

   Settings, in the Worker's Variables and Secrets in Cloudflare:
     RM_USERNAME, RM_PASSWORD   the website's own Rent Manager user (secrets)
     RM_COMPANY                 optional: the company code in Rent Manager's web
                                addresses; "evolution" (evolution.twa.rentmanager.com)
     RM_LOCATION_ID             optional: only for a company with several locations
     RM_PROPERTY_ID             optional: Charlotte Square is property 12, as in the
                                old site's Apply links
     RM_BASE_URL                only for local tests, which point it at a stub

   Rent Manager limits API calls per hour for the whole company, and the X-Rate
   headers on every reply say how many are left. So visitors never cause a
   call: a schedule (crons in wrangler.toml) fetches the list into D1 and the
   site reads that copy, which also keeps the list up if Rent Manager is down.

   How the units are read is two steps, because Rent Manager's field reference
   is behind a login. "Check connection" on the dashboard signs in and records
   what a unit looks like (field names and types, never resident data); the
   normalizer below reads those fields. The list reaches the site only after
   someone switches on "Show on website" on the dashboard.
   ============================================================================= */
import { leadTo, sendEmail } from './email.js';

const DEFAULT_COMPANY = 'evolution';
const DEFAULT_PROPERTY = 12;
const STALE_AFTER = 24 * 3600;       // an older list is not shown: it would mislead

// A furnished home is marked in Rent Manager itself, by "-F" on the end of the
// unit's name ("322-F"). The site shows it as "Unit 322" with a Furnished tag;
// taking the "-F" off in Rent Manager takes the tag off here.
const FURNISHED = /\s*-\s*F$/i;

export const rmConfigured = (env) => Boolean(env.RM_USERNAME && env.RM_PASSWORD);
export const company = (env) => String(env.RM_COMPANY || DEFAULT_COMPANY).trim().toLowerCase();
export const propertyId = (env) => Number.parseInt(env.RM_PROPERTY_ID || DEFAULT_PROPERTY, 10);
const apiBase = (env) => String(env.RM_BASE_URL || `https://${company(env)}.api.rentmanager.com`).replace(/\/+$/, '');

/** Rent Manager's own application for one unit, as the old site linked it. */
export const applyUrl = (env, unitId) =>
  `https://${company(env)}.twa.rentmanager.com/ApplyNow?locations=&unitID=${encodeURIComponent(unitId)}`;

export class RMError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}

/* ---- Talking to Rent Manager ------------------------------------------------ */
function rateFrom(res) {
  const n = (h) => { const v = res.headers.get(h); return v == null || v === '' ? null : Number(v); };
  return { limit: n('X-RateLimit'), remaining: n('X-RateRemaining'), resetIn: n('X-RateTimeLeft') };
}

export async function call(env, path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['X-RM12Api-ApiToken'] = token;
  let res;
  try {
    res = await fetch(apiBase(env) + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    throw new RMError(`Rent Manager could not be reached (${err.message}).`);
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  const total = res.headers.get('X-Total-Results');
  return { status: res.status, ok: res.ok, data, rate: rateFrom(res), total: total == null ? null : Number(total) };
}

/** What went wrong, in words the dashboard can show as they are. */
function explain(r, what) {
  const said = r.data && typeof r.data === 'object' ? (r.data.UserMessage || r.data.Message || r.data.DeveloperMessage || '') : '';
  const tail = said ? ` Rent Manager said: "${String(said).slice(0, 200)}"` : '';
  if (r.status === 401) return `Rent Manager did not accept the login. Check RM_USERNAME and RM_PASSWORD in Cloudflare, that the user has Web API access, and, if the company has more than one location, RM_LOCATION_ID.${tail}`;
  if (r.status === 403) return `The website's Rent Manager user is not allowed to read ${what}. Give it read access to properties and units.${tail}`;
  if (r.status === 404) return `Rent Manager found no ${what} for this user. Check the property number (RM_PROPERTY_ID, now ${'{pid}'}) and that the user can see that property.${tail}`;
  if (r.status === 429) return 'Rent Manager’s hourly limit on API calls is used up. The next scheduled refresh will try again.';
  if (r.status >= 500) return `Rent Manager had a problem answering (${r.status}). The next scheduled refresh will try again.${tail}`;
  return `Rent Manager answered ${r.status} when asked for ${what}.${tail}`;
}

export async function authorize(env) {
  const body = { Username: env.RM_USERNAME, Password: env.RM_PASSWORD };
  if (env.RM_LOCATION_ID) body.LocationID = Number(env.RM_LOCATION_ID);
  const r = await call(env, '/Authentication/AuthorizeUser', { method: 'POST', body });
  if (!r.ok) throw new RMError(explain(r, 'a login'), r.status);
  const token = typeof r.data === 'string' ? r.data
    : r.data && (r.data.Token || r.data.ApiToken || r.data.APIToken || r.data.token);
  if (!token) throw new RMError('Rent Manager accepted the login but sent back no token.', r.status);
  return { token, rate: r.rate };
}

export const asList = (data) => (Array.isArray(data) ? data
  : data && Array.isArray(data.Items) ? data.Items
  : data && typeof data === 'object' ? [data] : []);

/* ---- Storage: one row per key in rm_cache ---------------------------------- */
export async function getKey(env, key) {
  try {
    const row = await env.DB.prepare('SELECT ts, body FROM rm_cache WHERE key = ?').bind(key).first();
    return row ? { ...JSON.parse(row.body), ts: row.ts } : null;
  } catch {
    return null;   // no table yet
  }
}

export async function putKey(env, key, body) {
  const ts = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT INTO rm_cache (key, ts, body) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET ts = excluded.ts, body = excluded.body`,
  ).bind(key, ts, JSON.stringify(body)).run();
  return { ...body, ts };
}

export const getListing = (env) => getKey(env, 'listing');
export const getStatus = (env) => getKey(env, 'status');
export const getDiscovery = (env) => getKey(env, 'discovery');
export async function isPublished(env) {
  const p = await getKey(env, 'publish');
  return Boolean(p && p.on);
}
export const setPublished = (env, on) => putKey(env, 'publish', { on: Boolean(on) });

/* ---- Step 1: what a unit looks like ------------------------------------------
   Names and types of every field, and a sample value only for fields whose
   names say they are about the unit itself (status, dates, rent, size, rooms,
   number). Free text such as comments, and anything about people, is never
   copied: the summary is safe to paste into a chat. */
const SAMPLE_OK = /(status|vacan|occup|ready|avail|notice|move|date|rent|bed|bath|sq|foot|size|name|number|type|floor|active|web|listing|market|amount)/i;
const NEVER = /(tenant|lease|contact|owner|resident|person|user|phone|email|address|note|comment|ssn|birth|bank|account|history|first|last|full|middle|display|signer|agent|guarantor|occupant|emergency|vendor|employer)/i;

function describe(obj, depth = 0) {
  if (!obj || typeof obj !== 'object') return typeof obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'ApiUri') continue;
    if (Array.isArray(v)) {
      out[k] = v.length && typeof v[0] === 'object' && depth < 1 ? { list: describe(v[0], depth + 1) } : 'list';
    } else if (v && typeof v === 'object') {
      const keys = Object.keys(v);
      out[k] = keys.length === 1 && keys[0] === 'ApiUri' ? 'embed' : depth < 1 ? describe(v, depth + 1) : 'object';
    } else if (v !== null && SAMPLE_OK.test(k) && !NEVER.test(k)) {
      out[k] = `${typeof v}: ${String(v).slice(0, 40)}`;
    } else {
      out[k] = v === null ? 'null' : typeof v;
    }
  }
  return out;
}

// Embeds worth asking for: the unit's type, rent and status. Never people.
const WANTED_EMBED = /(type|rent|status|occup|vacan|market|avail|ready|notice|floor)/i;
const DISCOVERY_VERSION = 11;   // a bump runs one check and refresh right after the deploy

// Rent Manager sends a unit's ID, property, name and sort order and nothing
// more unless fields are asked for by name, and the list of names is behind a
// login. It ignores field names it does not know, refuses embeds it does not
// know, and returns an embed only when it is named in fields too. So the check
// asks for every likely name at once, keeps what comes back, and every
// refresh asks for exactly that. None of these names a person.
const BASE_FIELDS = ['UnitID', 'PropertyID', 'Name', 'SortOrder'];
const FIELD_GROUPS = [
  ['UnitTypeID', 'SquareFootage', 'Bedrooms', 'Bathrooms'],
  ['MarketRent', 'IsVacant', 'ReadyDate', 'AvailableDate'],
  ['Status', 'UnitStatus', 'IsReady', 'VacateDate', 'ExpectedMoveOutDate', 'IsDown', 'IsModel', 'IsActive'],
  ['SqFt', 'SquareFeet', 'Beds', 'Baths', 'Rent', 'DefaultRent', 'DateAvailable', 'NoticeDate', 'IsOnNotice', 'OccupancyStatus'],
];
// What this company's Rent Manager accepted on the first live checks (it
// refused MarketRents, and ignores field names it does not know). An embed
// only comes back when it is named in fields too.
const KNOWN_EMBEDS = ['UnitType', 'UnitStatuses', 'CurrentOccupancyStatus', 'CurrentUnitStatus', 'CurrentMarketRent'];
// Fields inside those embeds, asked for by dotted name in case the embeds
// come back as bare as the unit itself.
const NESTED = [
  'UnitType.Name', 'UnitType.Bedrooms', 'UnitType.Bathrooms', 'UnitType.SquareFootage', 'UnitType.MarketRent',
  'CurrentMarketRent.Amount', 'CurrentMarketRent.StartDate',
  'CurrentOccupancyStatus.Name', 'CurrentOccupancyStatus.StartDate', 'CurrentOccupancyStatus.EndDate',
  'CurrentUnitStatus.Name', 'CurrentUnitStatus.StartDate', 'CurrentUnitStatus.EndDate', 'CurrentUnitStatus.UnitStatusType',
  'UnitStatuses.Name', 'UnitStatuses.StartDate', 'UnitStatuses.EndDate', 'UnitStatuses.UnitStatusType',
];
const unique = (a) => [...new Set(a)];
const isStub = (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && 'ApiUri' in v;
const said = (d) => (d && typeof d === 'object'
  ? String(d.UserMessage || d.Message || d.DeveloperMessage || JSON.stringify(d)) : String(d || '')).slice(0, 400);

async function unitsQuery(env, token, extra) {
  const pid = propertyId(env);
  let r = await call(env, `/Units?filters=PropertyID,eq,${pid}${extra}`, { token });
  // If this company's units are filtered under another name, ask through the property.
  if (r.status === 400) r = await call(env, `/Properties/${pid}/Units?${extra.replace(/^&/, '')}`, { token });
  return r;
}

/** One request for a unit, logged for the field summary. */
async function ask(env, token, unitId, qs, budget, note) {
  budget.left--;
  const r = await call(env, `/Units/${unitId}${qs ? `?${qs}` : ''}`, { token });
  budget.rate = r.rate;
  budget.log.push({ note, status: r.status, said: r.ok ? '' : said(r.data) });
  return r;
}

/** The query string that asks for the accepted fields and embeds. */
function selectQuery(acc) {
  if (!acc) return '';
  const fields = acc.fields || [];
  const embeds = acc.mode === 'no-embeds' ? [] : acc.embeds || [];
  const parts = [];
  if (fields.length || embeds.length) {
    parts.push(`fields=${unique([...BASE_FIELDS, ...fields, ...(acc.mode === 'separate' ? [] : embeds),
      ...(acc.nested ? NESTED.filter((n) => embeds.includes(n.split('.')[0])) : [])]).join(',')}`);
  }
  if (embeds.length) parts.push(`${acc.embedParam || 'embeds'}=${embeds.join(',')}`);
  return parts.length ? `&${parts.join('&')}` : '';
}

export async function discover(env) {
  const { token } = await authorize(env);
  const pid = propertyId(env);
  const props = await call(env, '/Properties?pagesize=100', { token });
  const properties = props.ok ? asList(props.data).map((p) => ({
    id: p.PropertyID ?? p.Id ?? p.ID ?? null,
    name: p.Name ?? p.ShortName ?? p.PropertyName ?? '',
  })) : [];
  const one = await unitsQuery(env, token, '&pagesize=1');
  if (!one.ok) throw new RMError(explain(one, 'units').replace('{pid}', String(pid)), one.status);
  const sample = asList(one.data)[0];
  if (!sample) throw new RMError(`Rent Manager returned no units for property ${pid}.`, one.status);
  const id = sample.UnitID ?? sample.Id ?? sample.ID;

  const budget = { left: 8, log: [], rate: one.rate };
  // The unit's own record, which may carry every field and embed name.
  const inst = await ask(env, token, id, '', budget, 'the unit record');
  const full = inst.ok ? asList(inst.data)[0] || {} : {};
  const named = Object.keys(full).filter((k) => k !== 'ApiUri' && !BASE_FIELDS.includes(k) && !NEVER.test(k));
  const fullFields = named.filter((k) => full[k] === null || typeof full[k] !== 'object');
  const fullEmbeds = named.filter((k) => full[k] && typeof full[k] === 'object' && WANTED_EMBED.test(k));

  // Every plain field worth having (unknown names are ignored) and the known
  // embeds, named in fields as well, in one request; then the same with the
  // fields inside the embeds named too. If the combined request is refused,
  // fall back to checking each embed on its own.
  const plain = unique([...fullFields, ...FIELD_GROUPS.flat()]).filter((n) => !NEVER.test(n));
  let embeds = KNOWN_EMBEDS.slice();
  const both = (extra) => `fields=${unique([...BASE_FIELDS, ...plain, ...embeds, ...extra]).join(',')}&embeds=${embeds.join(',')}`;
  let r = await ask(env, token, id, both([]), budget, 'plain fields and the known embeds');
  if (!r.ok) {
    const ok = [];
    for (const e of KNOWN_EMBEDS) {
      if (budget.left < 3) break;
      const t = await ask(env, token, id, `fields=${[...BASE_FIELDS, e].join(',')}&embeds=${e}`, budget, `embed ${e} alone`);
      if (t.ok) ok.push(e);
    }
    embeds = ok;
    r = embeds.length ? await ask(env, token, id, both([]), budget, 'plain fields and the embeds that work') : r;
  }
  let sampleUnit = r.ok ? asList(r.data)[0] || null : null;
  let nested = false;
  if (r.ok && budget.left > 1) {
    const d = await ask(env, token, id, both(NESTED), budget, 'with fields inside the embeds named');
    const u = d.ok ? asList(d.data)[0] || null : null;
    // Keep the dotted names only if they bring back more than the plain request did.
    if (u && JSON.stringify(u).length > JSON.stringify(sampleUnit || {}).length) { sampleUnit = u; nested = true; }
  }
  // If the embeds still did not come back, try the other ways Rent Manager may
  // want them asked for, once, and record what each returns (field names and
  // types only, the same filter as the summary): the answer says whether the
  // request needs another form or the website's user needs another permission.
  let diagnostics = null;
  if (!sampleUnit || !embeds.some((e) => e in sampleUnit)) {
    diagnostics = [];
    const tries = [
      ['fields param alone (should drop SortOrder)', `/Units/${id}?fields=UnitID,Name`],
      ['embed, singular', `/Units/${id}?embed=UnitType&fields=UnitID,Name,UnitType`],
      ['the list, embeds', `/Units?filters=UnitID,eq,${id}&embeds=UnitType,CurrentUnitStatus,CurrentMarketRent`],
      ['linked: statuses', `/Units/${id}/UnitStatuses`],
      ['linked: market rents', `/Units/${id}/MarketRents`],
      ['unit types', '/UnitTypes?pagesize=2'],
    ];
    for (const [note, path] of tries) {
      const t = await call(env, path, { token });
      budget.rate = t.rate;
      const first = asList(t.data)[0];
      diagnostics.push({ note, path: path.replace(String(id), '{unit}'), status: t.status,
        said: t.ok ? '' : said(t.data), count: Array.isArray(t.data) ? t.data.length : t.ok ? 1 : 0,
        shape: t.ok && first && typeof first === 'object' ? describe(first) : null });
    }
  }
  const fields = sampleUnit ? plain.filter((n) => n in sampleUnit) : [];
  const acc = { fields, embeds: sampleUnit ? embeds.filter((e) => e in sampleUnit) : [], embedParam: 'embeds', mode: 'together', nested };
  const embedded = sampleUnit ? describe(sampleUnit) : null;
  return putKey(env, 'discovery', {
    v: DISCOVERY_VERSION, company: company(env), property: pid, properties, unitCount: one.total,
    fields: describe(sample), full: inst.ok ? describe(full) : `not readable (${inst.status})`,
    accepted: acc, embeds: acc.mode === 'no-embeds' ? [] : embeds,
    embedded, probes: budget.log, diagnostics, rate: budget.rate,
  });
}

/** True when the check could read nothing but unit numbers: what Rent Manager
 *  does when the website's user lacks the Units privilege. */
function onlyNumbers(found) {
  const acc = found && found.accepted;
  return Boolean(acc && !(acc.fields || []).length && !(acc.embeds || []).length);
}

/** The privilege Rent Manager named when it refused a diagnostic request. */
function neededPrivilege(found) {
  for (const d of (found && found.diagnostics) || []) {
    const m = /Required privilege:\s*([^.]+)/i.exec(d.said || '');
    if (m) return m[1].trim();
  }
  return null;
}

/** After a deploy that changes how the check works, run it once by itself,
 *  rather than waiting for the schedule: at most once an hour per version. */
export async function rediscoverIfStale(env) {
  if (!rmConfigured(env) || !env.DB) return;
  const found = await getDiscovery(env);
  if (found && (found.v || 1) >= DISCOVERY_VERSION) return;
  const tried = await getKey(env, `tried-v${DISCOVERY_VERSION}`);
  if (tried && Date.now() / 1000 - tried.ts < 3600) return;
  await putKey(env, `tried-v${DISCOVERY_VERSION}`, { at: Date.now() });
  try {
    await discover(env);
    await refresh(env);
  } catch (err) {
    await putKey(env, 'status', { ok: false, error: err.message, code: err.status || 0 });
  }
}

/* ---- Step 2: the open units -------------------------------------------------
   Reads the fields the connection check found. Where a unit's state cannot be
   read it is left off: an empty list says "ask the leasing team", a wrong one
   would send people to homes that are not free. */
const pick = (...vals) => vals.find((v) => v !== undefined && v !== null && v !== '');
const toNum = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(String(v).replace(/[$,]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const pos = (v) => { const n = toNum(v); return n && n > 0 ? n : null; };
const toDay = (v) => {
  if (!v) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v));
  return m && !m[1].startsWith('0001') && !m[1].startsWith('1900') ? m[1] : null;
};
const nameOf = (o) => {
  if (!o || typeof o !== 'object') return o;
  const inner = [o.UnitStatusType, o.StatusType, o.OccupancyStatusType, o.Type].find((t) => t && typeof t === 'object');
  return pick(o.Name, o.StatusName, o.Description, typeof o.Status === 'string' ? o.Status : undefined, inner && pick(inner.Name, inner.Description));
};
/** The status in force today from a list of status periods: started, not ended. */
function currentOf(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const today = new Date().toISOString().slice(0, 10);
  const live = list.filter((x) => x && typeof x === 'object')
    .map((x) => ({ x, from: toDay(pick(x.StartDate, x.DateFrom, x.EffectiveDate)) || '0000', to: toDay(pick(x.EndDate, x.DateTo)) }))
    .filter((r) => r.from <= today && (!r.to || r.to >= today))
    .sort((a, b) => (a.from < b.from ? 1 : -1));
  return live.length ? live[0].x : null;
}

function currentRent(u) {
  const direct = pick(pos(typeof u.MarketRent === 'object' ? undefined : u.MarketRent), pos(u.Rent), pos(u.AskingRent), pos(u.AdvertisedRent), pos(u.DefaultRent));
  if (direct) return direct;
  const cur = [u.CurrentMarketRent, u.MarketRent].find((o) => o && typeof o === 'object' && !Array.isArray(o));
  if (cur) {
    const a = toNum(pick(cur.Amount, cur.MarketRent, cur.Rent));
    if (a) return a;
  }
  const list = pick(u.MarketRents, u.UnitMarketRents);
  if (Array.isArray(list) && list.length) {
    const today = new Date().toISOString().slice(0, 10);
    const live = list
      .map((r) => ({ amount: toNum(pick(r.Amount, r.MarketRent, r.Rent)), from: toDay(pick(r.DateFrom, r.StartDate, r.EffectiveDate)) || '0000' }))
      .filter((r) => r.amount && r.from <= today)
      .sort((a, b) => (a.from < b.from ? 1 : -1));
    if (live.length) return live[0].amount;
  }
  const type = u.UnitType || {};
  return toNum(pick(type.MarketRent, type.Rent, type.DefaultRent));
}

/** Rent Manager's occupancy record for a unit: who is in it is never read,
 *  only its type (CurrentOccupant, and so on) and its move-out and notice dates. */
function occupancyOf(u) {
  const o = u.CurrentOccupancyStatus;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  return {
    hasType: 'OccupancyType' in o,
    type: typeof o.OccupancyType === 'string' ? o.OccupancyType.toLowerCase() : '',
    empty: !Object.keys(o).some((k) => o[k] !== null && o[k] !== '' && k !== 'MetaTag'),
    moveOut: toDay(pick(o.ExpectedMoveOutDate, o.MoveOutDate)),
    notice: toDay(o.NoticeDate),
    ended: toDay(o.EndDate),
  };
}

/** Bedrooms (part 1) or baths (part 2) from a unit type named like "2B/2B",
 *  "3BR/2BA" or "2 Bed / 1.5 Bath". */
function fromTypeName(type, part) {
  const m = /(\d+)\s*(?:B|BR|BD|Bed(?:room)?s?)\s*\/\s*(\d+(?:\.\d+)?)\s*(?:B|BA|Bath(?:room)?s?)\b/i.exec(String(type && type.Name || ''));
  return m ? Number(m[part]) : undefined;
}

export function normalize(env, u) {
  const type = u.UnitType && typeof u.UnitType === 'object' ? u.UnitType : {};
  const id = pick(u.UnitID, u.Id, u.ID);
  if (id === undefined) return null;
  const fromList = currentOf(u.UnitStatuses) || currentOf(u.OccupancyStatuses);
  const statusText = String(pick(
    nameOf(u.CurrentOccupancyStatus), nameOf(u.OccupancyStatus), nameOf(u.CurrentUnitStatus),
    nameOf(u.UnitStatus), nameOf(u.VacancyStatus), nameOf(u.Vacancy), nameOf(fromList),
    typeof u.Status === 'string' ? u.Status : nameOf(u.Status), '',
  )).toLowerCase();
  const vacantFlag = pick(u.IsVacant, u.Vacant);
  const t = statusText;
  // Order matters. "Vacant-Rented" and "Notice-Rented" are already leased; a
  // model, a down unit or an office is never for rent; "not ready" is empty
  // but being prepared, so it is listed as opening soon, not as available now.
  let status = 'unknown';
  const occ = occupancyOf(u);
  const today = new Date().toISOString().slice(0, 10);
  let occDate = null;
  if (occ && (occ.hasType || occ.empty) && !/model|\bdown\b|offline|admin|employee|unavailable|not available|hold/.test(t)) {
    if (/vacant/.test(occ.type) || occ.empty) status = 'vacant';
    else if (/future|pending|pre/.test(occ.type)) status = 'taken';
    else if (occ.ended && occ.ended < today) status = 'vacant';
    else if (occ.moveOut && occ.moveOut >= today) { status = 'notice'; occDate = occ.moveOut; }
    else status = 'taken';
    // A vacant unit still being prepared opens when it is ready.
    if (status === 'vacant' && /not ready|make[- ]?ready|unready/.test(t)) status = 'making-ready';
  }
  if (status !== 'unknown') { /* settled by the occupancy record */ }
  else if (/model|\bdown\b|offline|admin|employee|unavailable|not available|hold/.test(t)) status = 'taken';
  else if (/rented|leased|occupied/.test(t.replace(/un(rented|leased)/g, ''))) status = 'taken';
  else if (/not ready|make[- ]?ready|unready/.test(t)) status = 'making-ready';
  else if (vacantFlag === true || /vacant|available|ready/.test(t)) status = 'vacant';
  else if (/notice|vacating|move[- ]?out/.test(t)) status = 'notice';
  else if (vacantFlag === false) status = 'taken';
  const statusObj = [u.CurrentOccupancyStatus, u.OccupancyStatus, u.CurrentUnitStatus, u.UnitStatus, u.Vacancy, fromList]
    .find((o) => o && typeof o === 'object' && !Array.isArray(o)) || {};
  const available = occDate || toDay(pick(u.AvailableDate, u.ReadyDate, u.DateAvailable, u.VacateDate, u.ExpectedMoveOutDate,
    statusObj.AvailableDate, statusObj.ReadyDate, statusObj === u.CurrentOccupancyStatus ? undefined : statusObj.EndDate, statusObj.Date));
  return {
    id,
    unit: String(pick(u.Name, u.UnitName, u.Number, id)).trim(),
    // Where the unit type's room counts are blank, its name usually says them ("2B/2B").
    beds: pick(pos(u.Bedrooms), pos(u.Beds), pos(u.BedroomCount), pos(type.Bedrooms), pos(type.Beds), fromTypeName(type, 1)) ?? null,
    baths: pick(pos(u.Bathrooms), pos(u.Baths), pos(u.BathroomCount), pos(type.Bathrooms), pos(type.Baths), fromTypeName(type, 2)) ?? null,
    sqft: pick(pos(u.SquareFootage), pos(u.SqFt), pos(u.SquareFeet), pos(type.SquareFootage), pos(type.SqFt)) ?? null,
    rent: currentRent(u),
    status,
    available,
  };
}

/** The public shape: only what a listing shows, plus the Apply link. */
function publicUnit(env, n) {
  const today = new Date().toISOString().slice(0, 10);
  const future = n.available && n.available > today ? n.available : null;
  return {
    id: n.id, unit: n.unit, beds: n.beds, baths: n.baths, sqft: n.sqft, rent: n.rent,
    // "now", a date, or null for a unit being made ready with no date yet.
    available: n.status === 'vacant' ? (future || 'now') : future,
    apply: applyUrl(env, n.id),
  };
}

/* "Show On Web" is a user-defined field on the units in Rent Manager. It was
   meant as the leasing team's switch for a home spoken for before its lease is
   entered, but on its first live read it said No on all 72 units, so it cannot
   mean "hide" here: it is read and counted, not acted on. Read in a request of
   its own, so a Rent Manager that refuses it cannot cost the listing, and only
   that one field's value is looked at: the other user-defined fields hold gate
   codes and meter numbers.

   Units kept off by hand until Rent Manager catches up go in HIDDEN_UNITS, by
   unit number. 321: rented in October 2026, lease not yet entered. */
const HIDDEN_UNITS = new Set(['321']);

// Prices changed by the leasing team before Rent Manager has them: shown only
// while Rent Manager still reports the old price, so the moment its market
// rent changes, Rent Manager wins and the entry does nothing. Unit: [old, new].
// (307's $2,495 to $2,695 of October 2026 is gone: by December the lease worksheet and
// Rent Manager both had it at $2,495 again.) 314: $3,095 to $2,795 (December 2026,
// the leasing team's email), so it holds after holiday pricing ends. 218: $3,295 to
// $3,995 (December 2026, the leasing team: "the largest 3 bedroom available").
const PRICE_UPDATES = { 314: [3095, 2795], 218: [3295, 3995] };
// Homes on a special: the special price, the same way, and a "Special" tag. They
// end with the leasing special (half off the first month, the site's popup) on
// SPECIALS_UNTIL, Rochester's date: from the next day Rent Manager's price shows
// and the tag goes, with nothing to remove. 212: $2,695 to $2,295 (October 2026).
const SPECIALS_UNTIL = '2026-11-15';
const SPECIAL_PRICES = { 212: [2695, 2295] };
const rochesterToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const specialsOn = () => rochesterToday() <= SPECIALS_UNTIL;
const priceUpdates = () => (specialsOn() ? { ...PRICE_UPDATES, ...SPECIAL_PRICES } : PRICE_UPDATES);
// Furnished homes whose Rent Manager name does not end in "-F" yet.
const FURNISHED_UNITS = new Set(['307']);

// Holiday pricing, through HOLIDAY_UNTIL (Rochester's date). While it runs the
// site lists ONLY these homes, at these rents, each tagged "Holiday pricing",
// with the note "good through December 31 while available"; the day after,
// Rent Manager's own list and prices come back with nothing to remove. A home
// drops off as soon as Rent Manager has it spoken for (a lease or move-in
// entered, Vacant-Rented, pre-leased, model or down). The layouts, sizes and
// rents are the leasing team's own list, November 2026 (224 and 308 leased
// December 10; 301 and 402 by December 14). A home with `ami: true` is income-restricted, and the site says so.
// A home with `full: true` is listed at its new full rent, ahead of Rent Manager:
// no holiday tag, and not held to Rent Manager's lower rent (218, December 23).
const HOLIDAY_UNTIL = '2026-12-31';
const HOLIDAY = {
  218: { beds: 3, baths: 2, sqft: 1555, rent: 3995, full: true },
  314: { beds: 2, baths: 2, sqft: 1450, rent: 2795 },   // $2,895 until December 23
  320: { beds: 1, baths: 1, sqft: 765, rent: 1895 },
};
const holidayOn = () => rochesterToday() <= HOLIDAY_UNTIL;
const baseNumber = (unit) => String(unit).replace(/\s*-\s*F$/i, '').trim();
// Never above the home's own rent in Rent Manager: holiday pricing only ever lowers it.
// A `full` home is the exception: its rent is a new one Rent Manager does not have yet.
const holidayRent = (h, n) => (!h.full && n && n.rent ? Math.min(h.rent, n.rent) : h.rent);

/** The holiday homes as the site lists them: the leasing team's layout and
 *  rent, Rent Manager's ID (for Apply) and date. Spoken-for homes drop off. */
function holidayUnits(rm) {
  return Object.entries(HOLIDAY).map(([num, h]) => {
    const n = rm.find((u) => baseNumber(u.unit) === num);
    if (n && n.status === 'taken') return null;
    return {
      id: n ? n.id : null, unit: num, beds: h.beds, baths: h.baths, den: Boolean(h.den), sqft: h.sqft,
      rent: holidayRent(h, n),
      // Rent Manager's date when it has one still ahead; otherwise available now.
      available: n && n.available && n.available !== 'now' ? n.available : 'now',
      apply: n && n.apply ? n.apply : null,
      holiday: h.full ? null : HOLIDAY_UNTIL, ami: Boolean(h.ami),
    };
  }).filter(Boolean);
}
// "Show On Web": a user-defined field on each unit, which the leasing team turns to No when a
// home is rented, often before the lease or move-in is entered. A No keeps the home off the
// site whatever its status says, once the field is in use (some unit says Yes): one left at
// No on every unit, as it was at first, would otherwise empty the list. Blank is not No.
const SHOW_ON_WEB = /show\s*on\s*(the\s*)?web/i;
const SAYS_NO = /^(no|n|false|0|hide|hidden)$/i;
const SAYS_YES = /^(yes|y|true|1|show)$/i;

async function hiddenOnWeb(env, token) {
  const out = { read: false, found: false, hidden: [], shown: 0, code: null, shape: null };
  for (const qs of [
    '&pagesize=1000&fields=UnitID,UserDefinedValues&embeds=UserDefinedValues',
    '&pagesize=1000&fields=UnitID,UserDefinedValues&embeds=UserDefinedValues.UserDefinedField',
  ]) {
    const r = await unitsQuery(env, token, qs);
    out.code = r.status;
    if (!r.ok) continue;
    out.read = true;
    for (const u of asList(r.data)) {
      const values = Array.isArray(u.UserDefinedValues) ? u.UserDefinedValues : [];
      if (!out.shape && values[0] && typeof values[0] === 'object') out.shape = describe(values[0]);
      for (const v of values) {
        if (!v || typeof v !== 'object') continue;
        const name = pick(v.Name, v.FieldName, v.UserDefinedFieldName, v.UserDefinedField && v.UserDefinedField.Name);
        if (!SHOW_ON_WEB.test(String(name || ''))) continue;
        out.found = true;
        const said = String(pick(v.Value, v.FieldValue, '')).trim();
        if (SAYS_NO.test(said)) out.hidden.push(pick(u.UnitID, u.Id, u.ID));
        else if (SAYS_YES.test(said)) out.shown += 1;
      }
    }
    if (out.found) break;
  }
  return out;
}

/** For each fix made by hand above, what Rent Manager says now, and whether
 *  the fix is still doing anything: once it isn't, it can come out. Unit
 *  numbers, prices and open or not only, the same facts the listing shows. */
function overrideCheck(all, today) {
  const byNumber = (num) => all.find((n) => String(n.unit).replace(FURNISHED, '') === num);
  const isOpen = (n) => n.status === 'vacant' || n.status === 'making-ready' || (n.status === 'notice' && n.available && n.available > today);
  return {
    hidden: [...HIDDEN_UNITS].map((num) => {
      const n = byNumber(num);
      return { unit: num, rmOpen: n ? isOpen(n) : null, needed: Boolean(n && isOpen(n)) };
    }),
    prices: Object.entries(priceUpdates()).map(([num, [was, now]]) => {
      const n = byNumber(num);
      return { unit: num, rmRent: n ? n.rent : null, site: now, needed: Boolean(n && n.rent === was) };
    }),
    furnished: [...FURNISHED_UNITS].map((num) => {
      const n = byNumber(num);
      return { unit: num, rmName: n ? String(n.unit) : null, needed: Boolean(n && !FURNISHED.test(String(n.unit))) };
    }),
    // The holiday homes: what Rent Manager says of each, and whether it is listed.
    holiday: holidayOn() ? Object.entries(HOLIDAY).map(([num, h]) => {
      const n = byNumber(num);
      return { unit: num, rmStatus: n ? n.status : null, rmRent: n ? n.rent : null, site: holidayRent(h, n), listed: !(n && n.status === 'taken') };
    }) : [],
  };
}

export async function refresh(env) {
  const { token } = await authorize(env);
  const pid = propertyId(env);
  const found = await getDiscovery(env);
  const select = found && found.accepted ? selectQuery(found.accepted)
    : found && Array.isArray(found.embeds) && found.embeds.length ? `&embeds=${found.embeds.join(',')}` : '';
  const r = await unitsQuery(env, token, `&pagesize=1000${select}`);
  if (!r.ok) throw new RMError(explain(r, 'units').replace('{pid}', String(pid)), r.status);
  const rows = asList(r.data);
  const all = rows.map((u) => normalize(env, u)).filter(Boolean);
  // Counts behind the result, numbers only: how Rent Manager describes the
  // units' occupancy and status, and how they were read. Never who.
  const tally = (f) => rows.reduce((m, u) => { const k = f(u) || '(none)'; m[k] = (m[k] || 0) + 1; return m; }, {});
  const summary = {
    occupancyType: tally((u) => { const o = occupancyOf(u); return o ? (o.empty ? '(empty)' : o.type) : null; }),
    unitStatus: tally((u) => String(nameOf(u.CurrentUnitStatus) || '')),
    moveOutDates: rows.filter((u) => { const o = occupancyOf(u); return o && o.moveOut; }).length,
    noticeDates: rows.filter((u) => { const o = occupancyOf(u); return o && o.notice; }).length,
    read: all.reduce((m, n) => { m[n.status] = (m[n.status] || 0) + 1; return m; }, {}),
  };
  const today = new Date().toISOString().slice(0, 10);
  const web = await hiddenOnWeb(env, token).catch((err) => ({ read: false, found: false, hidden: [], shown: 0, code: err.status || 0, shape: null }));
  // Show On Web unreadable: keep the list as it was rather than let a switched-off home back on.
  if (!web.read) throw new RMError(`Rent Manager's Show On Web field could not be read (${web.code || 'no answer'}); the list was left as it was.`, web.code || 0);
  const webOn = web.found && web.shown > 0;
  const offWeb = new Set(webOn ? web.hidden.map(String) : []);
  const open = all.filter((n) => !HIDDEN_UNITS.has(String(n.unit).replace(/\s*-\s*F$/i, '')))
    .filter((n) => !offWeb.has(String(n.id)))
    .filter((n) => n.status === 'vacant' || n.status === 'making-ready'
    // A notice unit is listed only with a move-out date still to come:
    // without one there is nothing true to say about when it opens.
    || (n.status === 'notice' && n.available && n.available > today))
    .map((n) => publicUnit(env, n))
    .sort((a, b) => (a.beds ?? 9) - (b.beds ?? 9) || (a.rent ?? 1e9) - (b.rent ?? 1e9));
  // The holiday homes, whatever their Show On Web says: the leasing team named
  // them. With status, so one spoken for in Rent Manager drops off the site.
  const holiday = all.filter((n) => HOLIDAY[baseNumber(n.unit)])
    .map((n) => ({ ...publicUnit(env, n), status: n.status }));
  const listing = await putKey(env, 'listing', { property: pid, units: open, holiday });
  // The first time Rent Manager returns open units, the list goes on the site
  // by itself, as Evolution24 asked. Once the switch has been set either way
  // on the dashboard, that choice stands.
  // Unless the result looks wrong: more than a quarter of the building open at
  // once is far likelier a misread than a vacancy, so it waits for a person.
  const plausible = open.length <= Math.max(10, Math.ceil(all.length * 0.25));
  if (open.length && plausible && !(await getKey(env, 'publish'))) await setPublished(env, true);
  await putKey(env, 'status', {
    ok: true, total: all.length, open: open.length,
    unread: all.filter((n) => n.status === 'unknown').length,
    noRent: open.filter((n) => !n.rent).length, rate: r.rate,
    limited: onlyNumbers(found), needs: onlyNumbers(found) ? neededPrivilege(found) || 'Units' : null,
    plausible, summary,
    web: { read: web.read, found: web.found, sayNo: web.hidden.length, sayYes: web.shown, inUse: webOn, code: web.code, shape: web.shape,
      // Homes open by their status but kept off because Show On Web says No: numbers only.
      keptOff: all.filter((n) => offWeb.has(String(n.id)) && (n.status === 'vacant' || n.status === 'making-ready'
        || (n.status === 'notice' && n.available && n.available > today))).map((n) => String(n.unit)) },
    hiddenByHand: all.filter((n) => HIDDEN_UNITS.has(String(n.unit).replace(/\s*-\s*F$/i, ''))).length,
    overrides: overrideCheck(all, today),
  });
  return listing;
}

/** A public, wordless health line: whether the connection is set up, when it
 *  last ran, whether that worked, and Rent Manager's status code if not. No
 *  error text, field names or settings. */
export async function publicStatus(env) {
  const [st, published] = await Promise.all([getStatus(env), isPublished(env)]);
  return {
    configured: rmConfigured(env), published,
    at: st ? st.ts : null,
    ok: st ? Boolean(st.ok) : null,
    open: st && st.ok ? st.open : null,
    limited: Boolean(st && st.limited),
    code: st && !st.ok ? st.code || 0 : null,
    // Whether "Show On Web" could be read, and how many units it keeps off.
    web: st && st.web ? { read: st.web.read, found: st.web.found, inUse: Boolean(st.web.inUse), sayNo: st.web.sayNo, code: st.web.read ? null : st.web.code } : null,
    // The fixes made by hand, and whether Rent Manager has caught up with each.
    overrides: st && st.overrides ? st.overrides : null,
  };
}

/** What a unit looks like (field names and types, the same summary as the
 *  dashboard's, never resident data), readable for two hours after a
 *  connection check so the field mapping can be finished without copying it
 *  out of the dashboard. Otherwise null. */
export async function recentDiscovery(env) {
  const d = await getDiscovery(env);
  if (!d || !d.ts || Date.now() / 1000 - d.ts > 2 * 3600) return null;
  const st = await getStatus(env);
  const { v, company: co, property, unitCount, properties, embeds, fields, full, accepted: acc, embedded, probes, diagnostics, rate, ts } = d;
  return { v, company: co, property, unitCount, properties, embeds, fields, full, accepted: acc, embedded, probes, diagnostics, rate, ts,
    latest: st ? { at: st.ts, ok: st.ok, open: st.open, total: st.total, plausible: st.plausible, summary: st.summary } : null };
}

/** For the site: the list, only when switched on and recent enough to trust. */
export async function publicListing(env) {
  if (!(await isPublished(env))) return { units: [] };
  const l = await getListing(env);
  if (!l || !l.ts || Date.now() / 1000 - l.ts > STALE_AFTER) return { units: [] };
  // Holiday pricing: only the holiday homes. Until the first refresh after
  // this change stores them with their status, the open list stands in.
  if (holidayOn()) {
    const rm = Array.isArray(l.holiday) ? l.holiday : (l.units || []).map((u) => ({ ...u, status: 'vacant' }));
    return { updated: l.ts, units: holidayUnits(rm), holiday: { until: HOLIDAY_UNTIL } };
  }
  const units = (l.units || []).map((u) => (FURNISHED.test(String(u.unit)) || FURNISHED_UNITS.has(String(u.unit))
    ? { ...u, unit: String(u.unit).replace(FURNISHED, ''), furnished: true } : u));
  const prices = priceUpdates();
  const special = specialsOn();
  for (const u of units) {
    const p = prices[u.unit];
    if (p && u.rent === p[0]) u.rent = p[1];
    if (special && SPECIAL_PRICES[u.unit]) u.special = true;
  }
  // Also here, so a unit added to HIDDEN_UNITS comes off at once, not at the next refresh.
  return { updated: l.ts, units: units.filter((u) => !HIDDEN_UNITS.has(String(u.unit))) };
}

/** The scheduled run: first a connection check if there has never been one,
 *  then the list. Rent Manager goes down for maintenance now and then ("Database
 *  updates are in progress"), and the site keeps showing the last list through
 *  it, so a failure only emails once it has lasted ALERT_AFTER. A refused sign-in
 *  or a missing privilege will not fix itself, so it emails at once. Once an
 *  email has gone out, the first good refresh sends an all-clear. */
const ALERT_AFTER = 3 * 3600;
const alertTo = (env) => {
  const to = String(env.ALERT_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
  return to.length ? to : leadTo(env);
};

export async function scheduledRefresh(env) {
  if (!rmConfigured(env) || !env.DB) return;
  const before = await getStatus(env);
  if (before && before.rate && before.rate.remaining !== null && before.rate.remaining < 5
      && Date.now() / 1000 - before.ts < (before.rate.resetIn || 0)) return;   // leave the hour's last calls alone
  const now = Math.floor(Date.now() / 1000);
  const failing = Boolean(before && !before.ok);
  try {
    const found = await getDiscovery(env);
    if (!found || (found.v || 1) < DISCOVERY_VERSION || (onlyNumbers(found) && Date.now() / 1000 - found.ts > 3600)) {
      await discover(env);
    }
    await refresh(env);
    if (failing && before.alerted) {
      const to = alertTo(env);
      if (to.length) {
        await sendEmail(env, {
          to,
          subject: 'Charlotte Square: the Rent Manager listing is updating again',
          text: 'The website is reading the open units from Rent Manager again, and the list on the site is current. Nothing needs doing.',
        }).catch(() => {});
      }
    }
  } catch (err) {
    const since = failing && before.failingSince ? before.failingSince : now;
    const needsPerson = err.status === 401 || err.status === 403;
    const alerted = failing && Boolean(before.alerted);
    const due = !alerted && (needsPerson || now - since >= ALERT_AFTER);
    await putKey(env, 'status', { ok: false, error: err.message, code: err.status || 0, failingSince: since, alerted: alerted || due });
    if (due) {
      const to = alertTo(env);
      if (to.length) {
        const hours = Math.round((now - since) / 3600);
        await sendEmail(env, {
          to,
          subject: 'Charlotte Square: the Rent Manager listing stopped updating',
          text: `The website could not read the open units from Rent Manager${hours > 1 ? ` for the last ${hours} hours` : hours === 1 ? ' for the last hour' : ''}.\n\n${err.message}\n\nThe site keeps showing the last list for up to a day, then shows "Ask about availability". The dashboard's Rent Manager panel has the details and a Check connection button. You will get one more email when it is updating again.`,
        }).catch(() => {});
      }
    }
  }
}
