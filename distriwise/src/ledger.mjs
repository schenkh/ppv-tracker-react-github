// Reads the ledger CSV and adds it up per channel.

/** Minimal CSV parser: commas, double-quoted fields, "" as an escaped quote. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? 0 : Number(v));
const SUMMED = ['minutes', 'cost', 'reach', 'page_views', 'installs_tracked', 'installs_self_reported', 'active_week2'];

/**
 * Adds up ledger rows per channel id.
 * "placement" rows count as placements; number columns are summed from every row,
 * so results can sit on their own "result" rows or on the placement they belong to.
 */
export function totalsByChannel(rows) {
  const totals = {};
  for (const r of rows) {
    if (!r.channel) continue;
    const t = (totals[r.channel] ??= { placements: 0, firstDate: null, hasRetention: false, ...Object.fromEntries(SUMMED.map((k) => [k, 0])) });
    if ((r.kind || 'placement') === 'placement') t.placements++;
    for (const k of SUMMED) t[k] += num(r[k]);
    if (r.active_week2 !== '' && r.active_week2 != null) t.hasRetention = true;
    if (r.date && (!t.firstDate || r.date < t.firstDate)) t.firstDate = r.date;
  }
  return totals;
}

/** One CSV line from an object, in the order of `header`. */
export function toCsvRow(header, obj) {
  return header.map((h) => {
    const v = String(obj[h] ?? '');
    return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  }).join(',');
}

export const LEDGER_HEADER = ['date', 'kind', 'channel', 'place', 'asset', 'phrase', 'hook', 'minutes', 'cost', 'reach', 'page_views', 'installs_tracked', 'installs_self_reported', 'active_week2', 'note'];

/**
 * Adds up results per customer phrase, so you can see which sentences bring installs.
 * A number counts toward a phrase only when its row names that phrase, so give each
 * phrase its own tracked link if you want installs split this way.
 */
export function totalsByPhrase(rows) {
  const out = {};
  for (const r of rows) {
    if (!r.phrase) continue;
    const t = (out[r.phrase] ??= { phrase: r.phrase, placements: 0, reach: 0, page_views: 0, tracked: 0, self: 0, channels: new Set() });
    if ((r.kind || 'placement') === 'placement') t.placements++;
    t.reach += num(r.reach);
    t.page_views += num(r.page_views);
    t.tracked += num(r.installs_tracked);
    t.self += num(r.installs_self_reported);
    if (r.channel) t.channels.add(r.channel);
  }
  return Object.values(out)
    .map((t) => {
      const installs = Math.max(t.tracked, t.self);
      return {
        phrase: t.phrase, placements: t.placements, reach: t.reach, page_views: t.page_views, installs,
        installsPerPlacement: t.placements ? installs / t.placements : null,
        channels: [...t.channels].sort(),
      };
    })
    .sort((a, b) => b.installs - a.installs || b.page_views - a.page_views || b.reach - a.reach);
}
