import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, totalsByChannel } from '../src/ledger.mjs';
import { verdictFor } from '../src/verdict.mjs';
import { applyThemes, sentenceAround } from '../src/themes.mjs';
import { parseFeedPage } from '../src/mine.mjs';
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
  const one = { feed: { entry: { 'im:rating': { label: '4' }, title: { label: 'T' }, content: { label: 'C' }, updated: { label: '2026-01-01T00:00:00-07:00' } } } };
  assert.deepEqual(parseFeedPage(one, 'A'), [{ app: 'A', rating: 4, date: '2026-01-01T00:00:00-07:00', title: 'T', text: 'C' }]);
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
