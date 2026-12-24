// Builds the weekly page: verdicts per channel, then what customers say in their own words.
// Review text comes from the internet, so everything is escaped before it reaches the page.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n, d = 1) => (n == null ? '–' : Number(n).toFixed(d));

function verdictRow(v) {
  const detail = v.change ? `<p class="change"><strong>Change:</strong> ${esc(v.change)}</p>` : '';
  return `<article class="channel v-${esc(v.verdict.replace(/\s/g, '-'))}">
    <header><h3>${esc(v.name)}</h3><span class="pill">${esc(v.verdict)}</span></header>
    <p>${esc(v.reason)}</p>${detail}
    <dl>
      <div><dt>Installs</dt><dd>${v.installs ?? '–'}</dd></div>
      <div><dt>Placements</dt><dd>${v.placements ?? '–'}</dd></div>
      <div><dt>Installs per hour</dt><dd>${fmt(v.installsPerHour)}</dd></div>
      <div><dt>Evidence</dt><dd>${esc(v.evidence)}</dd></div>
    </dl>
  </article>`;
}

function themeBlock(t, total) {
  const apps = Object.entries(t.byApp).sort((a, b) => b[1] - a[1]).map(([a, n]) => `${esc(a)} ${n}`).join(' · ');
  const quotes = t.quotes.map((q) => `<li><q>${esc(q.quote)}</q><span class="src">${esc(q.app)}, ${q.rating}★ ${esc(q.year)}</span></li>`).join('');
  return `<article class="theme">
    <header><h3>${esc(t.label)}</h3><span class="count">${t.count}<small> of ${total}</small></span></header>
    <ul class="quotes">${quotes || '<li class="src">No quotable sentence found.</li>'}</ul>
    <p class="src">${apps}</p>
  </article>`;
}

function phraseTable(phrases) {
  if (!phrases.length) {
    return '<p class="meta">No phrases logged yet. Add <code>phrase=</code> to a ledger row to see which customer sentences bring installs.</p>';
  }
  const rows = phrases.map((p) => `<tr><td>${esc(p.label)}</td><td>${p.placements}</td><td>${p.reach}</td><td>${p.page_views}</td><td>${p.installs}</td><td>${fmt(p.installsPerPlacement, 2)}</td><td>${esc(p.channels.join(', '))}</td></tr>`).join('');
  return `<div class="tablewrap"><table><thead><tr><th>Phrase</th><th>Placements</th><th>Reach</th><th>Page views</th><th>Installs</th><th>Installs per placement</th><th>Channels</th></tr></thead><tbody>${rows}</tbody></table></div>
  <p class="meta">A number counts toward a phrase only when its ledger row names that phrase.</p>`;
}

export function buildWeekPage({ profile, verdicts, phrases = [], language, today }) {
  const lang = language
    ? `<p class="meta">${language.total} reviews from ${language.apps} apps, newest ${esc(language.newest)}, oldest ${esc(language.oldest)}. Counts are keyword matches, so treat them as rough minimums.${language.failed?.length ? ` Could not fetch: ${esc(language.failed.map((f) => f.app).join(', '))}.` : ''}</p>
       <div class="themes">${language.themes.filter((t) => t.count > 0).map((t) => themeBlock(t, language.total)).join('')}</div>`
    : `<p class="meta">No reviews mined yet. Run <code>node src/cli.mjs mine ${esc(profile.id)}</code>.</p>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(profile.name)} distribution week</title>
<meta name="claude:search" content="A weekly distribution page for one app. It shows a verdict for each marketing channel (keep going, continue, change or stop) with the numbers behind it, followed by themes from competitor app reviews with reviewers' own sentences and counts. A plain report page with status pills and quote lists. Also known as a channel scorecard or growth ledger.">
<style>
/* Layout idea: verdict cards first as a scannable column, then review themes in a two-column grid of quotes. */
:root{--paper:#f4f6f5;--surface:#fff;--ink:#17282b;--muted:#566b6e;--line:#d5dddb;--accent:#b86a00;
  --good:#1f7a4d;--warn:#a05a00;--bad:#a3312b;--idle:#566b6e;
  --display:"Avenir Next","Segoe UI",system-ui,sans-serif;--body:"Segoe UI",system-ui,-apple-system,sans-serif}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--paper:#111b1d;--surface:#18262a;--ink:#e6eeed;--muted:#9db0b1;--line:#2c3f43;--accent:#f0a93b;--good:#5fc892;--warn:#f0a93b;--bad:#f08a84;--idle:#9db0b1;color-scheme:dark}}
:root[data-theme="dark"]{--paper:#111b1d;--surface:#18262a;--ink:#e6eeed;--muted:#9db0b1;--line:#2c3f43;--accent:#f0a93b;--good:#5fc892;--warn:#f0a93b;--bad:#f08a84;--idle:#9db0b1;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:400 16px/1.5 var(--body)}
main{max-width:1000px;margin:0 auto;padding:36px 20px 72px;display:flex;flex-direction:column;gap:40px}
h1,h2,h3{font-family:var(--display);margin:0;line-height:1.2;text-wrap:balance}
h1{font-size:32px}h2{font-size:22px}h3{font-size:17px}
p{margin:0}section{display:flex;flex-direction:column;gap:16px}
.meta,.src{color:var(--muted);font-size:14px}
.channels,.themes{display:grid;gap:16px}
@media (min-width:760px){.themes{grid-template-columns:1fr 1fr}}
article{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:10px;min-width:0}
article header{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
.channel{border-left:4px solid var(--idle)}
.pill{font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:var(--idle);white-space:nowrap}
.v-continue{border-left-color:var(--good)}.v-continue .pill{color:var(--good)}
.v-change,.v-keep-going{border-left-color:var(--warn)}.v-change .pill,.v-keep-going .pill{color:var(--warn)}
.v-stop{border-left-color:var(--bad)}.v-stop .pill{color:var(--bad)}
dl{display:flex;flex-wrap:wrap;gap:8px 28px;margin:0;font-variant-numeric:tabular-nums}
dt{font-size:13px;color:var(--muted)}dd{margin:0;font-weight:600}
.count{font:700 22px var(--display);color:var(--accent);white-space:nowrap}.count small{font:400 13px var(--body);color:var(--muted)}
.quotes{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.quotes li{border-left:2px solid var(--line);padding-left:12px;display:flex;flex-direction:column;gap:2px;overflow-wrap:anywhere}
code{font-size:14px}
.tablewrap{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:6px}
table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:8px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
th:first-child,td:first-child,th:last-child,td:last-child{text-align:left}
th{color:var(--muted);font-weight:600}tr:last-child td{border-bottom:0}
</style></head><body><main>
<header><h1>${esc(profile.name)} distribution week</h1><p class="meta">${esc(profile.summary || '')} Built ${esc(today)}.</p></header>
<section><h2>Channel verdicts</h2>
<div class="channels">${verdicts.map(verdictRow).join('') || '<p class="meta">No channels in the profile yet.</p>'}</div></section>
<section><h2>Which phrases bring installs</h2>${phraseTable(phrases)}</section>
<section><h2>What competitors' users say</h2>${lang}</section>
</main></body></html>
`;
}
