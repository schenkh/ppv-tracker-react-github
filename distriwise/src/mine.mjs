// Fetches the newest reviews of competitor apps from Apple's public review feed.
// The feed is undocumented: it returns up to 10 pages of 50 reviews per app per storefront.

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

export function parseFeedPage(json, appName) {
  let entries = json?.feed?.entry ?? [];
  if (!Array.isArray(entries)) entries = [entries];
  return entries
    .filter((e) => e['im:rating'])
    .map((e) => ({
      app: appName,
      rating: Number(e['im:rating'].label),
      date: e.updated?.label ?? '',
      title: e.title?.label ?? '',
      text: e.content?.label ?? '',
    }));
}

export async function fetchReviews(app, storefront = 'us', log = () => {}) {
  const reviews = [];
  for (let page = 1; page <= 10; page++) {
    const url = `https://itunes.apple.com/${storefront}/rss/customerreviews/page=${page}/id=${app.id}/sortby=mostrecent/json`;
    const batch = parseFeedPage(await getJson(url), app.name);
    if (!batch.length) break;
    reviews.push(...batch);
    await sleep(200);
  }
  log(`${app.name}: ${reviews.length} reviews`);
  return reviews;
}

export async function fetchAll(profile, log) {
  const all = [];
  const failed = [];
  for (const app of profile.competitors) {
    try {
      all.push(...(await fetchReviews(app, profile.storefront, log)));
    } catch (e) {
      failed.push({ app: app.name, error: e.message });
      log(`${app.name}: FAILED (${e.message})`);
    }
  }
  return { reviews: all, failed };
}
