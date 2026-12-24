const test = require('node:test');
const assert = require('node:assert');
const { lineOf, lineMatches } = require('../emig-static/stops.js');
const e = (key, mode, shortName, longName) => ({ key, emma: { trip: { route: { mode, shortName, longName } } }, emig: null });
const all = [
  e('t6', 'TRAM', '6'), e('t1', 'TRAM', '1', 'Nagyállomás - Egyetem'), e('t1v', 'TRAM', '1V'),
  e('tt1', 'TRAMTRAIN', '<span class="MNR2007">&#449;</span>', '1'),
  e('h5', 'SUBURBAN_RAILWAY', '<span class="MNR2007">&#440;</span>', 'H5'),
  e('ic', 'RAIL', '<span class="MNR2007">&#542;</span>', 'Budapest - Szeged'),
  { key: 'emig', emma: null, emig: {} }, { key: 'bare', emma: { trip: {} } }
];
const find = q => lineMatches(all, q).map(x => x.key);

test('line names come from the long name when the short one is only an icon', () => {
  assert.strictEqual(lineOf(all[4]), 'H5');
  assert.strictEqual(lineOf(all[5]), '');
  assert.strictEqual(lineOf(all[6]), '');
});
test('finds a tram line however it is typed', () => {
  for (const q of ['6', ' 6 ', '6-os', '6os', '6-os villamos', '6 villamos', '6-os Villamos', 'tram 6', '6-OS'])
    assert.deepStrictEqual(find(q), ['t6'], q);
});
test('line numbers match exactly and respect the vehicle type', () => {
  assert.deepStrictEqual(find('1'), ['t1', 'tt1']);
  assert.deepStrictEqual(find('1v'), ['t1v']);
  assert.deepStrictEqual(find('6 hév'), []);
});
test('HÉV lines and whole vehicle types', () => {
  for (const q of ['H5', 'h5', 'H5-ös', 'h5 hév', 'HÉV', 'hev']) assert.deepStrictEqual(find(q), ['h5'], q);
  assert.deepStrictEqual(find('villamos'), ['t6', 't1', 't1v', 'tt1']);
});
test('other searches are not line searches', () => {
  for (const q of ['', 'kecskemét', '736', 'széll kálmán', '6 kecskemét', 'villamos megálló', 'constructor', '__proto__', '6 toString']) assert.deepStrictEqual(find(q), [], q);
});
