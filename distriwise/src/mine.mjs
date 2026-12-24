// Fetches the newest reviews of competitor apps from Apple's public review feed.
// The feed is undocumented: it returns up to 10 pages of 50 reviews per app per storefront.
// Read too fast, it answers with an empty page instead of an error, so the miner paces itself,
// waits and asks again on an empty answer, and reports apps that still came back empty.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, tries = 3) {
  let lastError;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastError = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw new Error(`${url}: ${lastError.message}`);
}

/** App Store ids from a mix of plain ids and App Store links. */
export function parseAppIds(inputs) {
  const ids = [];
  for (const raw of inputs) {
    const m = /(?:^|\/id)(\d{6,12})(?:\D|$)/.exec(String(raw).trim());
    if (m && !ids.includes(Number(m[1]))) ids.push(Number(m[1]));
  }
  return ids;
}

/** Names and rating counts for a list of App Store ids. */
export async function lookupApps(ids, storefront = 'us') {
  if (!ids.length) return [];
  const json = await getJson(`https://itunes.apple.com/lookup?id=${ids.join(',')}&country=${storefront}`);
  const byId = new Map((json.results || []).map((r) => [r.trackId, r]));
  return ids.map((id) => {
    const r = byId.get(id);
    return r ? { name: shortName(r.trackName), id, ratings: r.userRatingCount ?? 0, genre: r.primaryGenreName } : { name: `App ${id}`, id, ratings: 0, missing: true };
  });
}

/** Apps matching a search term, to help pick competitors. */
export async function searchApps(term, storefront = 'us', limit = 15) {
  const json = await getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=software&country=${storefront}&limit=${limit}`);
  return (json.results || []).map((r) => ({ name: shortName(r.trackName), id: r.trackId, ratings: r.userRatingCount ?? 0, genre: r.primaryGenreName }));
}

// "Daylio Journal - Mood Tracker" -> "Daylio Journal"
export const shortName = (name) => String(name).split(/\s[-–—:|]\s|: /)[0].trim() || String(name);

export function parseFeedPage(json, appName, country) {
  let entries = json?.feed?.entry ?? [];
  if (!Array.isArray(entries)) entries = [entries];
  return entries
    .filter((e) => e['im:rating'])
    .map((e) => ({
      id: e.id?.label ?? '',
      app: appName,
      ...(country ? { country } : {}),
      rating: Number(e['im:rating'].label),
      date: e.updated?.label ?? '',
      title: e.title?.label ?? '',
      text: e.content?.label ?? '',
    }));
}

const PACE_MS = 1200;
const EMPTY_WAITS_MS = [3000, 10000, 25000];

export async function fetchReviews(app, storefront = 'us', { get = getJson, wait = sleep } = {}) {
  const reviews = [];
  for (let page = 1; page <= 10; page++) {
    const url = `https://itunes.apple.com/${storefront}/rss/customerreviews/page=${page}/id=${app.id}/sortby=mostrecent/json`;
    let batch = [];
    for (let attempt = 0; attempt <= EMPTY_WAITS_MS.length && !batch.length; attempt++) {
      if (attempt) await wait(EMPTY_WAITS_MS[attempt - 1]);
      batch = parseFeedPage(await get(url), app.name, storefront);
    }
    if (!batch.length) break;
    reviews.push(...batch);
    if (batch.length < 50) break;
    await wait(PACE_MS);
  }
  return reviews;
}

/** Adds newly fetched reviews to the ones already saved, so the archive grows past the feed's 500 cap. */
export function mergeReviews(saved, fresh) {
  const key = (r) => (r.id ? `${r.app}|${r.country || ''}|${r.id}` : `${r.app}|${r.country || ''}|${r.date}|${r.title}`);
  const seen = new Map(saved.map((r) => [key(r), r]));
  let added = 0;
  for (const r of fresh) {
    if (!seen.has(key(r))) added++;
    seen.set(key(r), r);
  }
  return { reviews: [...seen.values()], added };
}

export async function fetchAll(profile, log) {
  const all = [];
  const failed = [];
  const storefronts = profile.storefronts?.length ? profile.storefronts : [profile.storefront || 'us'];
  const empty = [];
  for (const app of profile.competitors) {
    const counts = [];
    for (const sf of storefronts) {
      try {
        const batch = await fetchReviews(app, sf);
        all.push(...batch);
        counts.push(`${sf} ${batch.length}`);
        if (!batch.length) empty.push({ app: app.name, storefront: sf });
      } catch (e) {
        failed.push({ app: app.name, storefront: sf, error: e.message });
        counts.push(`${sf} failed`);
      }
    }
    log(`${app.name}: ${counts.join(', ')}`);
  }
  return { reviews: all, failed, empty };
}
