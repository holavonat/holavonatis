const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// holiday.js is optional: without it there is nothing to test.
const files = ['static', 'emig-static'].map(d => path.join(__dirname, '..', d, 'holiday.js')).filter(f => fs.existsSync(f));
const { phaseAt, formatLeft } = files.length ? require(files[0]) : {};
const skip = files.length ? false : 'holiday.js is not present';
const at = s => phaseAt(Date.parse(s + '+01:00'));

test('Christmas is exactly 24 and 25 December, Budapest time', { skip }, () => {
  assert.strictEqual(at('2026-12-23T23:59:59'), null);
  assert.deepStrictEqual(at('2026-12-24T00:00:00'), { kind: 'christmas', id: 'christmas-2026', year: 2026 });
  assert.strictEqual(at('2026-12-25T23:59:59').kind, 'christmas');
  assert.strictEqual(at('2026-12-26T00:00:00'), null);
});

test('31 December counts down to midnight, in any year', { skip }, () => {
  assert.deepStrictEqual(at('2026-12-31T23:59:50'), { kind: 'countdown', id: 'newyear-2027', year: 2027, msLeft: 10000 });
  assert.strictEqual(at('2031-12-31T00:00:00').msLeft, 86400000);
});

test('1 January celebrates the new year, then stops', { skip }, () => {
  assert.deepStrictEqual(at('2027-01-01T00:00:00'), { kind: 'newyear', id: 'newyear-2027', year: 2027 });
  assert.strictEqual(at('2027-01-02T00:00:00'), null);
  assert.strictEqual(phaseAt(Date.parse('2026-07-01T12:00:00Z')), null);
});

test('countdown text', { skip }, () => {
  assert.strictEqual(formatLeft(86400000), '24:00:00');
  assert.strictEqual(formatLeft(10000), '00:00:10');
  assert.strictEqual(formatLeft(1), '00:00:01');
});

test('both sites ship the same holiday script', { skip: files.length < 2 && 'needs both copies' }, () => {
  assert.strictEqual(fs.readFileSync(files[0], 'utf8'), fs.readFileSync(files[1], 'utf8'));
});
