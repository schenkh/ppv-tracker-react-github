import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, totalsByChannel, totalsByPhrase, toCsvRow, LEDGER_HEADER } from '../src/ledger.mjs';
import { verdictFor } from '../src/verdict.mjs';
import { applyThemes, sentenceAround } from '../src/themes.mjs';
import { parseFeedPage, parseAppIds, shortName, fetchReviews, mergeReviews } from '../src/mine.mjs';
import { DEFAULT_THEMES } from '../src/default-themes.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildWeekPage } from '../src/week.mjs';

const channel = (extra = {}) => ({ id: 'c', name: 'Channel', start: '2027-01-01', ...extra });
const totals = (extra = {}) => ({
  placements: 9, minutes: 120, cost: 0, reach: 900, page_views: 40, installs_tracked: 0,
  installs_self_reported: 0, active_week2: 0, hasRetention: false, firstDate: '2027-01-01', ...extra,
});
const after = '2027-02-01'; // past the 3-week box
const during = '2027-01-10';

test('csv: quoted commas, escaped quotes, blank lines', () => {
  const rows = parseCsv('a,b,c\n1,"x, y","say ""hi"""\n\n2,,\r\n');
  assert.deepEqual(rows, [{ a: '1', b: 'x, y', c: 'say "hi"' }, { a: '2', b: '', c: '' }]);
});

test('ledger: placements counted, numbers summed from result rows too', () => {
  const t = totalsByChannel(parseCsv(
    'date,kind,channel,minutes,reach,installs_tracked,installs_self_reported,active_week2\n' +
    '2027-01-05,placement,c,30,100,,,\n2027-01-03,placement,c,30,50,,,\n2027-01-20,result,c,,,6,4,3\n'));
  assert.equal(t.c.placements, 2);
  assert.equal(t.c.minutes, 60);
  assert.equal(t.c.installs_tracked, 6);
  assert.equal(t.c.firstDate, '2027-01-03');
  assert.equal(t.c.hasRetention, true);
});

test('verdict: nothing logged', () => {
  assert.equal(verdictFor(channel(), undefined, {}, after).verdict, 'not started');
});

test('verdict: too few placements is keep going, even after the time box', () => {
  assert.equal(verdictFor(channel(), totals({ placements: 3 }), {}, during).verdict, 'keep going');
  const late = verdictFor(channel(), totals({ placements: 3 }), {}, after);
  assert.equal(late.verdict, 'keep going');
  assert.match(late.reason, /run out/);
});

test('verdict: output done but time box still running is keep going', () => {
  assert.equal(verdictFor(channel(), totals(), {}, during).verdict, 'keep going');
});

test('verdict: threshold met is continue; takes the larger of tracked and self-reported', () => {
  const v = verdictFor(channel(), totals({ installs_tracked: 3, installs_self_reported: 6 }), {}, during);
  assert.equal(v.verdict, 'continue');
  assert.equal(v.installs, 6);
  assert.equal(v.evidence, 'self-reported');
  assert.equal(v.installsPerHour, 3);
});

test('verdict: threshold met but poor retention is change at the retention stage', () => {
  const v = verdictFor(channel(), totals({ installs_tracked: 10, active_week2: 1, hasRetention: true }), {}, after);
  assert.equal(v.verdict, 'change');
  assert.equal(v.stage, 'retention');
});

test('verdict: first miss diagnoses the stage', () => {
  assert.equal(verdictFor(channel(), totals({ reach: 90 }), {}, after).stage, 'reach');
  assert.equal(verdictFor(channel(), totals({ page_views: 0 }), {}, after).stage, 'ask');
  assert.equal(verdictFor(channel(), totals({ installs_tracked: 1 }), {}, after).stage, 'store page');
});

test('verdict: a miss after a change is stop', () => {
  const v = verdictFor(channel({ changes: [{ date: '2027-01-15', what: 'new hook' }] }), totals({ installs_tracked: 1 }), {}, after);
  assert.equal(v.verdict, 'stop');
});

test('verdict: channel rules override app rules', () => {
  const v = verdictFor(channel({ rules: { min_installs: 2 } }), totals({ installs_tracked: 2 }), { min_installs: 50 }, during);
  assert.equal(v.verdict, 'continue');
});

test('themes: counts per app and quotes the matching sentence', () => {
  const reviews = [
    { app: 'A', rating: 5, date: '2026-03-01', title: 'Good', text: 'Nice colours. I forget everything that happened by therapy so this acts as a diary. Thanks.' },
    { app: 'B', rating: 4, date: '2025-01-01', title: 'Ok', text: 'It helps me remember my week before each therapy session, which is great.' },
    { app: 'B', rating: 1, date: '2025-01-01', title: 'Bad', text: 'Crashes.' },
  ];
  const [t] = applyThemes(reviews, [{ id: 'm', label: 'Memory', pattern: '(forget|remember)[^.]{0,120}(therap|session)' }]);
  assert.equal(t.count, 2);
  assert.deepEqual(t.byApp, { A: 1, B: 1 });
  assert.ok(t.quotes.some((q) => q.quote === 'I forget everything that happened by therapy so this acts as a diary.'));
});

test('themes: long sentences are trimmed', () => {
  const text = 'word '.repeat(100) + 'therapy.';
  assert.ok(sentenceAround(text, 400, 80).length <= 80);
});

test('feed: a single entry object and the app-info entry are handled', () => {
  const one = { feed: { entry: { id: { label: '77' }, 'im:rating': { label: '4' }, title: { label: 'T' }, content: { label: 'C' }, updated: { label: '2026-01-01T00:00:00-07:00' } } } };
  assert.deepEqual(parseFeedPage(one, 'A'), [{ id: '77', app: 'A', rating: 4, date: '2026-01-01T00:00:00-07:00', title: 'T', text: 'C' }]);
  assert.deepEqual(parseFeedPage({ feed: { entry: [{ title: { label: 'app info' } }] } }, 'A'), []);
  assert.deepEqual(parseFeedPage({ feed: {} }, 'A'), []);
});

test('week page: review text is escaped', () => {
  const html = buildWeekPage({
    profile: { id: 'x', name: 'X' }, today: '2027-01-01', verdicts: [],
    language: { total: 1, apps: 1, newest: 'n', oldest: 'o', themes: [{ label: 'L', count: 1, byApp: { A: 1 }, quotes: [{ quote: '<script>alert(1)</script>', app: 'A', rating: 5, year: '2026' }] }] },
  });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('csv: a written row reads back the same', () => {
  const row = { date: '2027-01-01', kind: 'placement', channel: 'c', hook: 'He said "hi", twice', note: 'line\nbreak' };
  const [back] = parseCsv(LEDGER_HEADER.join(',') + '\n' + toCsvRow(LEDGER_HEADER, row) + '\n');
  assert.equal(back.hook, row.hook);
  assert.equal(back.note, row.note);
  assert.equal(back.reach, '');
});

test('phrases: ranked by installs, larger of tracked and self-reported, unnamed rows ignored', () => {
  const rows = parseCsv(
    'kind,channel,phrase,reach,page_views,installs_tracked,installs_self_reported\n' +
    'placement,tiktok,memory,500,20,,\nplacement,reddit,memory,100,5,,\nresult,tiktok,memory,,,4,6\n' +
    'placement,tiktok,paywall,900,30,1,\nresult,tiktok,,,,50,\n');
  const [first, second] = totalsByPhrase(rows);
  assert.equal(first.phrase, 'memory');
  assert.equal(first.installs, 6);
  assert.equal(first.placements, 2);
  assert.equal(first.installsPerPlacement, 3);
  assert.deepEqual(first.channels, ['reddit', 'tiktok']);
  assert.equal(second.phrase, 'paywall');
  assert.equal(totalsByPhrase(rows).length, 2);
});

test('app ids: plain ids and App Store links, duplicates dropped', () => {
  assert.deepEqual(parseAppIds(['1194023242', 'https://apps.apple.com/us/app/daylio-journal/id1194023242?uo=4', 'https://apps.apple.com/app/id1562706384', 'nonsense']), [1194023242, 1562706384]);
});

test('short names drop the tagline', () => {
  assert.equal(shortName('Daylio Journal - Mood Tracker'), 'Daylio Journal');
  assert.equal(shortName('Clarity: CBT Self Help Journal'), 'Clarity');
  assert.equal(shortName('Stoic'), 'Stoic');
});

test('starter themes compile and find the obvious cases', () => {
  const reviews = [
    { app: 'A', rating: 3, date: '2026', title: 't', text: 'I wish there was a dark mode for the evening entries I make.' },
    { app: 'A', rating: 1, date: '2026', title: 't', text: 'The app crashes every single time I try to open my history.' },
    { app: 'B', rating: 5, date: '2026', title: 't', text: 'I switched from another tracker and this one is far simpler.' },
  ];
  const counts = Object.fromEntries(applyThemes(reviews, DEFAULT_THEMES).map((t) => [t.id, t.count]));
  assert.equal(counts.wish, 1);
  assert.equal(counts.broken, 1);
  assert.equal(counts.switch, 1);
});

test('cli: log creates the ledger, adds the channel, and verdict reads it', () => {
  const home = mkdtempSync(join(tmpdir(), 'distriwise-'));
  mkdirSync(join(home, 'apps', 'demo'), { recursive: true });
  writeFileSync(join(home, 'apps', 'demo', 'profile.json'), JSON.stringify({ name: 'Demo', competitors: [], themes: [{ id: 'memory', label: 'Forgetting the week', pattern: 'x' }], channels: [] }));
  const run = (...a) => execFileSync(process.execPath, [join(import.meta.dirname, '..', 'src', 'cli.mjs'), ...a], { env: { ...process.env, DISTRIWISE_HOME: home }, encoding: 'utf8' });
  run('log', 'demo', 'channel=tiktok', 'place=@acct', 'phrase=memory', 'hook=He said "hi", twice', 'reach=400', 'date=2027-01-02');
  run('log', 'demo', 'kind=result', 'channel=tiktok', 'phrase=memory', 'installs_tracked=6', 'date=2027-01-09');
  const ledger = parseCsv(readFileSync(join(home, 'apps', 'demo', 'ledger.csv'), 'utf8'));
  assert.equal(ledger.length, 2);
  assert.equal(ledger[0].hook, 'He said "hi", twice');
  assert.equal(JSON.parse(readFileSync(join(home, 'apps', 'demo', 'profile.json'), 'utf8')).channels[0].id, 'tiktok');
  const out = run('verdict', 'demo');
  assert.match(out, /tiktok: CONTINUE \(evidence: tracked\)/);
  assert.match(out, /6 installs\s+1 placements\s+Forgetting the week/);
  assert.throws(() => run('log', 'demo', 'place=x'), /channel= is required/);
  assert.throws(() => run('log', 'demo', 'channel=a', 'bogus=1'), /Unknown key/);
  run('week', 'demo');
  assert.match(readFileSync(join(home, 'out', 'demo', 'week.html'), 'utf8'), /Forgetting the week<\/td><td>1<\/td>/);
});

const feedPage = (n, start = 0) => ({ feed: { entry: Array.from({ length: n }, (_, i) => ({ id: { label: String(start + i) }, 'im:rating': { label: '5' }, title: { label: 't' }, content: { label: 'c' }, updated: { label: '2026-01-01' } })) } });
const noWait = async () => {};

test('feed: an empty answer is asked for again before it is believed', async () => {
  const calls = [];
  const answers = [feedPage(0), feedPage(0), feedPage(50), feedPage(0), feedPage(20, 50)];
  const get = async (url) => { calls.push(url); return answers.shift() ?? feedPage(0); };
  const reviews = await fetchReviews({ name: 'A', id: 1 }, 'us', { get, wait: noWait });
  assert.equal(reviews.length, 70);
  assert.equal(calls.length, 5);
  assert.equal(reviews[0].country, 'us');
});

test('feed: a storefront with no reviews stops after the retries', async () => {
  let calls = 0;
  const reviews = await fetchReviews({ name: 'A', id: 1 }, 'gb', { get: async () => { calls++; return feedPage(0); }, wait: noWait });
  assert.equal(reviews.length, 0);
  assert.equal(calls, 4);
});

test('merge: the archive grows and repeats are not counted twice', () => {
  const saved = [{ id: '1', app: 'A', country: 'us' }, { id: '2', app: 'A', country: 'us' }];
  const { reviews, added } = mergeReviews(saved, [{ id: '2', app: 'A', country: 'us' }, { id: '3', app: 'A', country: 'us' }, { id: '1', app: 'A', country: 'gb' }]);
  assert.equal(reviews.length, 4);
  assert.equal(added, 2);
});
