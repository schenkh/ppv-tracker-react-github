// Turns raw reviews into themes: how often each one appears and the reviewers' own sentences.

const normalise = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();

/** The sentence that contains position `index`, trimmed to `max` characters. */
export function sentenceAround(text, index, max = 220) {
  const before = text.slice(0, index);
  const start = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '), before.lastIndexOf(' — ')) + 1;
  const rest = text.slice(index);
  const endMatch = rest.search(/[.!?](\s|$)/);
  const end = endMatch === -1 ? text.length : index + endMatch + 1;
  let sentence = text.slice(start, end).replace(/^[\s—]+/, '').trim();
  if (sentence.length > max) sentence = sentence.slice(0, max - 1).trimEnd() + '…';
  return sentence;
}

/**
 * reviews: [{ app, rating, date, title, text }]
 * themes:  [{ id, label, pattern }]
 * Returns themes sorted by count, each with per-app counts and up to `maxQuotes` quotes
 * spread across different apps.
 */
export function applyThemes(reviews, themes, maxQuotes = 4) {
  return themes
    .map((theme) => {
      const re = new RegExp(theme.pattern, 'i');
      const byApp = {};
      const candidates = [];
      for (const r of reviews) {
        const text = normalise(`${r.title} — ${r.text}`);
        const m = re.exec(text);
        if (!m) continue;
        byApp[r.app] = (byApp[r.app] || 0) + 1;
        const quote = sentenceAround(text, m.index);
        if (quote.length >= 40) candidates.push({ quote, app: r.app, rating: r.rating, year: (r.date || '').slice(0, 4) });
      }
      const count = Object.values(byApp).reduce((a, b) => a + b, 0);
      return { id: theme.id, label: theme.label, count, byApp, quotes: pickQuotes(candidates, maxQuotes) };
    })
    .sort((a, b) => b.count - a.count);
}

// Shorter quotes read better; take one per app before repeating an app.
function pickQuotes(candidates, max) {
  const sorted = [...candidates].sort((a, b) => a.quote.length - b.quote.length);
  const picked = [];
  const usedApps = new Set();
  const seen = new Set();
  for (const pass of [true, false]) {
    for (const c of sorted) {
      if (picked.length >= max) return picked;
      if (seen.has(c.quote) || (pass && usedApps.has(c.app))) continue;
      picked.push(c);
      seen.add(c.quote);
      usedApps.add(c.app);
    }
  }
  return picked;
}
