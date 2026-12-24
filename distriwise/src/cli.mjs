#!/usr/bin/env node
// Distriwise commands. Run `node src/cli.mjs help` for the list.
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAll, lookupApps, mergeReviews, parseAppIds, searchApps } from './mine.mjs';
import { applyThemes } from './themes.mjs';
import { parseCsv, totalsByChannel, totalsByPhrase, toCsvRow, LEDGER_HEADER } from './ledger.mjs';
import { verdictsFor, DEFAULT_RULES } from './verdict.mjs';
import { buildWeekPage } from './week.mjs';
import { DEFAULT_THEMES } from './default-themes.mjs';

const HELP = `Distriwise

  find <search words>              list App Store apps matching a search, to pick competitors
  init <app> <id or link>...       start a profile for <app> from competitor ids or App Store links
  mine <app>                       fetch competitor reviews and build the themes
  log <app> key=value ...          add a row to the ledger (channel= is required)
  verdict <app>                    print a verdict per channel and the phrase leaderboard
  week <app>                       write out/<app>/week.html

<app> is a short name you choose, used as the folder under apps/.
Ledger keys: ${LEDGER_HEADER.join(', ')}`;

const root = process.env.DISTRIWISE_HOME || join(dirname(fileURLToPath(import.meta.url)), '..');
const [command, ...args] = process.argv.slice(2);
const today = new Date().toISOString().slice(0, 10);
const fail = (msg) => { console.error(msg); process.exit(1); };
const save = async (path, text) => { await mkdir(dirname(path), { recursive: true }); await writeFile(path, text); };
const readJson = async (path) => (existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : null);

function pathsFor(appId) {
  if (!appId || !/^[a-z0-9][a-z0-9-]*$/.test(appId)) fail('Give the app a short name in lowercase letters, digits and hyphens, for example: marigram');
  return {
    profile: join(root, 'apps', appId, 'profile.json'),
    ledger: join(root, 'apps', appId, 'ledger.csv'),
    reviews: join(root, 'data', appId, 'reviews.json'),
    language: join(root, 'out', appId, 'language.json'),
    week: join(root, 'out', appId, 'week.html'),
  };
}

async function loadProfile(appId) {
  const paths = pathsFor(appId);
  if (!existsSync(paths.profile)) fail(`No profile for "${appId}". Start one with: node src/cli.mjs init ${appId} <competitor ids or App Store links>`);
  return { paths, profile: { id: appId, ...JSON.parse(await readFile(paths.profile, 'utf8')) } };
}

const table = (apps) => apps.map((a) => `${String(a.id).padEnd(12)} ${String(a.ratings).padStart(8)} ratings  ${a.name}${a.genre ? `  (${a.genre})` : ''}`).join('\n');

const commands = {
  async find() {
    if (!args.length) fail('Usage: find <search words>');
    const apps = await searchApps(args.join(' '));
    console.log(apps.length ? table(apps) : 'No apps found.');
    console.log('\nPass the ids you want to: node src/cli.mjs init <app> <id> <id> ...');
  },

  async init() {
    const [appId, ...inputs] = args;
    const paths = pathsFor(appId);
    if (existsSync(paths.profile)) fail(`A profile for "${appId}" already exists at ${paths.profile}.`);
    const ids = parseAppIds(inputs);
    if (!ids.length) fail('Give at least one competitor: an App Store id or link. Use `find <search words>` to look some up.');
    const apps = await lookupApps(ids);
    const missing = apps.filter((a) => a.missing);
    if (missing.length) fail(`Not found on the US App Store: ${missing.map((a) => a.id).join(', ')}`);
    const profile = {
      name: appId[0].toUpperCase() + appId.slice(1),
      summary: '',
      storefronts: ['us'],
      competitors: apps.map(({ name, id }) => ({ name, id })),
      themes: DEFAULT_THEMES,
      rules: DEFAULT_RULES,
      channels: [],
    };
    await save(paths.profile, JSON.stringify(profile, null, 2) + '\n');
    console.log(`${table(apps)}\n\nSaved ${paths.profile}\nNext: node src/cli.mjs mine ${appId}`);
  },

  async mine() {
    const { paths, profile } = await loadProfile(args[0]);
    const { reviews: fresh, failed, empty } = await fetchAll(profile, console.log);
    for (const f of failed) console.log(`Could not fetch ${f.app} (${f.storefront}): ${f.error}`);
    const { reviews, added } = mergeReviews((await readJson(paths.reviews)) || [], fresh);
    if (!reviews.length) fail('No reviews fetched. Check the network and the competitor ids.');
    await save(paths.reviews, JSON.stringify(reviews));
    const dates = reviews.map((r) => r.date.slice(0, 10)).filter(Boolean).sort();
    const language = {
      built: today, total: reviews.length, apps: new Set(reviews.map((r) => r.app)).size,
      oldest: dates[0], newest: dates.at(-1), failed, themes: applyThemes(reviews, profile.themes || []),
    };
    await save(paths.language, JSON.stringify(language, null, 2));
    console.log(`\n${language.total} reviews from ${language.apps} apps (${added} new since the last run)`);
    for (const t of language.themes) console.log(`${String(t.count).padStart(5)}  ${t.id.padEnd(14)} ${t.label}`);
    if (empty.length) {
      console.log(`\nNo answer this time for: ${empty.map((e) => `${e.app} (${e.storefront})`).join(', ')}.\nThe feed goes quiet when read too fast. Run mine again later; reviews already saved are kept.`);
    }
    console.log(`\nSaved ${paths.language}`);
  },

  async log() {
    const { paths, profile } = await loadProfile(args[0]);
    const row = { date: today, kind: 'placement' };
    for (const pair of args.slice(1)) {
      const i = pair.indexOf('=');
      if (i < 1) fail(`"${pair}" is not key=value.`);
      const key = pair.slice(0, i);
      if (!LEDGER_HEADER.includes(key)) fail(`Unknown key "${key}". Keys: ${LEDGER_HEADER.join(', ')}`);
      row[key] = pair.slice(i + 1);
    }
    if (!row.channel) fail('channel= is required, for example channel=tiktok');
    if (!['placement', 'result'].includes(row.kind)) fail('kind= must be placement or result.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) fail('date= must look like 2027-01-31.');
    if (!existsSync(paths.ledger)) await save(paths.ledger, LEDGER_HEADER.join(',') + '\n');
    else {
      const header = (await readFile(paths.ledger, 'utf8')).split(/\r?\n/)[0];
      if (header !== LEDGER_HEADER.join(',')) fail(`${paths.ledger} has different columns from this version. Expected:\n${LEDGER_HEADER.join(',')}`);
    }
    await appendFile(paths.ledger, toCsvRow(LEDGER_HEADER, row) + '\n');
    if (!(profile.channels || []).some((c) => c.id === row.channel)) {
      const stored = JSON.parse(await readFile(paths.profile, 'utf8'));
      (stored.channels ??= []).push({ id: row.channel, name: row.channel, start: row.date, changes: [] });
      await save(paths.profile, JSON.stringify(stored, null, 2) + '\n');
      console.log(`New channel "${row.channel}" added to the profile with the default rules.`);
    }
    console.log(`Logged ${row.kind} for ${row.channel} on ${row.date}.`);
  },

  async verdict() {
    const { paths, profile } = await loadProfile(args[0]);
    if (!existsSync(paths.ledger)) console.log(`No ledger yet. Add the first row with: node src/cli.mjs log ${profile.id} channel=<name> place=<where> phrase=<theme id>\n`);
    const { verdicts, phrases } = await judge(paths, profile);
    if (!verdicts.length) console.log('No channels yet.');
    for (const v of verdicts) {
      console.log(`${v.name}: ${v.verdict.toUpperCase()} (evidence: ${v.evidence})\n  ${v.reason}${v.change ? `\n  Change: ${v.change}` : ''}\n`);
    }
    if (phrases.length) {
      console.log('Phrases, best first:');
      for (const p of phrases) console.log(`  ${String(p.installs).padStart(4)} installs  ${String(p.placements).padStart(3)} placements  ${p.label}`);
    }
  },

  async week() {
    const { paths, profile } = await loadProfile(args[0]);
    const html = buildWeekPage({ profile, ...(await judge(paths, profile)), language: await readJson(paths.language), today });
    await save(paths.week, html);
    console.log(`Saved ${paths.week}`);
  },

  async help() { console.log(HELP); },
};

async function judge(paths, profile) {
  const rows = existsSync(paths.ledger) ? parseCsv(await readFile(paths.ledger, 'utf8')) : [];
  const labels = Object.fromEntries((profile.themes || []).map((t) => [t.id, t.label]));
  return {
    verdicts: verdictsFor(profile, totalsByChannel(rows), today),
    phrases: totalsByPhrase(rows).map((p) => ({ ...p, label: labels[p.phrase] || p.phrase })),
  };
}

if (!commands[command]) { console.log(HELP); process.exit(command ? 1 : 0); }
await commands[command]().catch((e) => fail(e.message));
