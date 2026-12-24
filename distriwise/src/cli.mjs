#!/usr/bin/env node
// Distriwise commands. Usage: node src/cli.mjs <mine|verdict|week> <app>
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAll } from './mine.mjs';
import { applyThemes } from './themes.mjs';
import { parseCsv, totalsByChannel } from './ledger.mjs';
import { verdictsFor } from './verdict.mjs';
import { buildWeekPage } from './week.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [command, appId] = process.argv.slice(2);
const today = new Date().toISOString().slice(0, 10);

if (!['mine', 'verdict', 'week'].includes(command) || !appId) {
  console.error('Usage: node src/cli.mjs <mine|verdict|week> <app>\n  <app> is a folder name under apps/, for example: marigram');
  process.exit(1);
}

const paths = {
  profile: join(root, 'apps', appId, 'profile.json'),
  ledger: join(root, 'apps', appId, 'ledger.csv'),
  reviews: join(root, 'data', appId, 'reviews.json'),
  language: join(root, 'out', appId, 'language.json'),
  week: join(root, 'out', appId, 'week.html'),
};
if (!existsSync(paths.profile)) {
  console.error(`No profile at ${paths.profile}. Copy apps/marigram/profile.json and edit it.`);
  process.exit(1);
}
const profile = { id: appId, ...JSON.parse(await readFile(paths.profile, 'utf8')) };
const save = async (path, text) => { await mkdir(dirname(path), { recursive: true }); await writeFile(path, text); };
const readJson = async (path) => (existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : null);

async function mine() {
  const { reviews, failed } = await fetchAll(profile, console.log);
  if (!reviews.length) throw new Error('No reviews fetched. Check the network and the competitor ids.');
  await save(paths.reviews, JSON.stringify(reviews));
  const dates = reviews.map((r) => r.date.slice(0, 10)).filter(Boolean).sort();
  const language = {
    built: today, total: reviews.length, apps: new Set(reviews.map((r) => r.app)).size,
    oldest: dates[0], newest: dates.at(-1), failed, themes: applyThemes(reviews, profile.themes || []),
  };
  await save(paths.language, JSON.stringify(language, null, 2));
  console.log(`\n${language.total} reviews, ${language.apps} apps`);
  for (const t of language.themes) console.log(`${String(t.count).padStart(5)}  ${t.label}`);
  console.log(`\nSaved ${paths.language}`);
}

async function loadVerdicts() {
  const rows = existsSync(paths.ledger) ? parseCsv(await readFile(paths.ledger, 'utf8')) : [];
  return verdictsFor(profile, totalsByChannel(rows), today);
}

async function verdict() {
  if (!existsSync(paths.ledger)) console.log(`No ledger yet. Copy apps/${appId}/ledger.example.csv to ledger.csv and replace the rows.\n`);
  for (const v of await loadVerdicts()) {
    console.log(`${v.name}: ${v.verdict.toUpperCase()} (evidence: ${v.evidence})\n  ${v.reason}${v.change ? `\n  Change: ${v.change}` : ''}\n`);
  }
}

async function week() {
  const html = buildWeekPage({ profile, verdicts: await loadVerdicts(), language: await readJson(paths.language), today });
  await save(paths.week, html);
  console.log(`Saved ${paths.week}`);
}

await { mine, verdict, week }[command]().catch((e) => { console.error(e.message); process.exit(1); });
