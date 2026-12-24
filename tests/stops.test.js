const test = require('node:test');
const assert = require('node:assert');
const { stopBoard, stopNames, fold, budapestNowSec } = require('../emig-static/stops.js');

const H = 3600;
function st(name, arr, dep, delayMin, track) {
  const d = (delayMin || 0) * 60;
  return {
    stop: { name, lat: 46.9, lon: 19.7, platformCode: track || '' },
    scheduledArrival: arr, scheduledDeparture: dep,
    realtimeArrival: arr + d, realtimeDeparture: dep + d,
    arrivalDelay: d, departureDelay: d
  };
}
function entry(key, stoptimes) { return { key, emma: { trip: { tripHeadsign: 'X', stoptimes } }, emig: null }; }
const K = 'Kecskemét';

test('sorts upcoming trains by expected, not scheduled, time', () => {
  const late = entry('late', [st('A', 17 * H, 17 * H), st(K, 18 * H, 18 * H + 60, 40, '3'), st('B', 19 * H, 19 * H)]);
  const ok = entry('ok', [st('A', 17 * H, 17 * H), st(K, 18.25 * H, 18.25 * H + 60), st('B', 19 * H, 19 * H)]);
  const b = stopBoard([late, ok], K, 17.5 * H);
  assert.deepStrictEqual(b.upcoming.map(r => r.key), ['ok', 'late']);
  assert.strictEqual(b.upcoming[1].delayMin, 40);
  assert.strictEqual(b.upcoming[1].track, '3');
  assert.strictEqual(b.upcoming[0].track, '');
});

test('marks starting, terminating and at-station trains', () => {
  const now = 18 * H;
  const b = stopBoard([
    entry('first', [st(K, 18 * H, 18.1 * H), st('B', 19 * H, 19 * H)]),
    entry('last', [st('A', 17 * H, 17 * H), st(K, 18.2 * H, 18.2 * H)]),
    entry('here', [st('A', 17 * H, 17 * H), st(K, now - 60, now + 60), st('B', 19 * H, 19 * H)])
  ], K, now);
  const by = Object.fromEntries(b.upcoming.map(r => [r.key, r]));
  assert.strictEqual(by.first.role, 'start');
  assert.strictEqual(by.first.expected, 18.1 * H);
  assert.strictEqual(by.last.role, 'end');
  assert.strictEqual(by.here.atStation, true);
  assert.strictEqual(by.last.atStation, false);
});

test('recently departed trains are listed newest first and dropped after 30 minutes', () => {
  const mk = (k, t) => entry(k, [st('A', 15 * H, 15 * H), st(K, t, t), st('B', 20 * H, 20 * H)]);
  const b = stopBoard([mk('old', 17 * H), mk('m20', 18 * H - 1200), mk('m5', 18 * H - 300)], K, 18 * H);
  assert.deepStrictEqual(b.departed.map(r => r.key), ['m5', 'm20']);
  assert.strictEqual(b.upcoming.length, 0);
});

test('overnight trips count correctly on both sides of midnight', () => {
  const trip = entry('n', [st('A', 22 * H, 22 * H), st(K, 24.5 * H, 24.5 * H), st('B', 26 * H, 26 * H)]);
  assert.strictEqual(stopBoard([trip], K, 23.5 * H).upcoming.length, 1);
  assert.strictEqual(stopBoard([trip], K, 0.25 * H).upcoming.length, 1);
  assert.strictEqual(stopBoard([trip], K, 0.75 * H).departed.length, 1);
  const long = entry('l', [st('A', 18 * H, 18 * H), st(K, 32.6 * H, 32.6 * H)]);
  assert.strictEqual(stopBoard([long], K, 18.5 * H).upcoming.length, 1);
});

test('trains leaving just after midnight are listed the evening before', () => {
  const trip = entry('t', [st(K, 0.3 * H, 0.3 * H), st('B', 2 * H, 2 * H)]);
  const b = stopBoard([trip], K, 23.6 * H);
  assert.strictEqual(b.upcoming.length, 1);
  assert.strictEqual(Math.round(b.upcoming[0].wait / 60), 42);
  assert.strictEqual(stopBoard([trip], K, 0.2 * H).upcoming.length, 1);
  assert.strictEqual(stopBoard([trip], K, 0.4 * H).departed.length, 1);
  // A daytime trip is not tomorrow's
  const day = entry('d', [st(K, 8 * H, 8 * H), st('B', 9 * H, 9 * H)]);
  const later = stopBoard([day], K, 20 * H);
  assert.strictEqual(later.upcoming.length + later.departed.length, 0);
});

test('ignores EMIG-only and stopless entries', () => {
  assert.deepStrictEqual(stopBoard([{ key: 'e', emma: null, emig: {} }, { key: 'x', emma: { trip: {} } }], K, 0),
    { upcoming: [], departed: [], lat: null, lon: null });
});

test('station search ignores accents and puts prefix matches first', () => {
  const es = [entry('a', [st('Kiskunfélegyháza', 1, 1), st('Alsó-Kecskemét', 1, 1), st(K, 1, 1)]), entry('b', [st(K, 1, 1)])];
  assert.strictEqual(fold('Őrség'), 'orseg');
  assert.deepStrictEqual(stopNames(es, 'kecskemet', 5), [K, 'Alsó-Kecskemét']);
  assert.strictEqual(stopNames(es, 'k', 1).length, 1);
});

test('clock is Budapest time in winter and summer', () => {
  assert.strictEqual(budapestNowSec(new Date('2026-12-24T17:30:05Z')), 18.5 * H + 5);
  assert.strictEqual(budapestNowSec(new Date('2026-07-01T22:00:00Z')), 0);
});
