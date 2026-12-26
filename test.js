/* Run with: node test.js */
const assert = require('assert');
const F = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

// Two columns of fixed width, the shape a mainframe report or a bank statement export arrives in.
const REPORT = [
  'NAME        CITY        TOTAL',
  'Ana Ruiz    Lisbon      1240.50',
  'Ben Carter  Berlin       980.00',
  'Cara Diaz   Milan        500.25'
].join('\n');

test('finds the gaps in a fixed-width report', () => {
  const lines = F.splitLines(REPORT);
  // The cut lands inside the blank run that separates the columns, not on the first space of it.
  assert.deepStrictEqual(F.detectBoundaries(lines), [11, 21]);
});

test('splits a line on the detected gaps', () => {
  const lines = F.splitLines(REPORT);
  const cuts = F.detectBoundaries(lines);
  assert.deepStrictEqual(F.splitLine(lines[1], cuts), ['Ana Ruiz', 'Lisbon', '1240.50']);
});

test('keeps the header row as the first row', () => {
  const out = F.toRows(REPORT);
  assert.deepStrictEqual(out.rows[0], ['NAME', 'CITY', 'TOTAL']);
});

test('splits every row of the report', () => {
  const out = F.toRows(REPORT);
  assert.strictEqual(out.rows.length, 4);
  assert.deepStrictEqual(out.rows[3], ['Cara Diaz', 'Milan', '500.25']);
});

test('cuts given by hand are used instead of detection', () => {
  const out = F.toRows(REPORT, { cuts: [12, 24] });
  assert.deepStrictEqual(out.cuts, [12, 24]);
  assert.deepStrictEqual(out.rows[2], ['Ben Carter', 'Berlin', '980.00']);
});

test('widths can be turned into cuts', () => {
  assert.deepStrictEqual(F.boundariesFromWidths([10, 8, 6]), [10, 18]);
});

test('a single narrow gap is still a boundary', () => {
  const lines = ['AA BB', 'CC DD'];
  assert.deepStrictEqual(F.detectBoundaries(lines), [2]);
  assert.deepStrictEqual(F.splitLine('AA BB', [2]), ['AA', 'BB']);
});

test('a wide gap puts the cut in the middle of the gap', () => {
  const lines = ['AA    BB', 'CC    DD'];
  assert.deepStrictEqual(F.detectBoundaries(lines), [4]);
  assert.deepStrictEqual(F.splitLine('AA    BB', [4]), ['AA', 'BB']);
});

test('a gap can be ignored when it is too narrow to trust', () => {
  const lines = ['AA BB', 'CC DD'];
  assert.deepStrictEqual(F.detectBoundaries(lines, { minGap: 3 }), []);
});

test('no gaps at all means one column', () => {
  const lines = ['ABCDEFG', 'HIJKLMN'];
  const out = F.toRows(lines.join('\n'));
  assert.deepStrictEqual(out.cuts, []);
  assert.deepStrictEqual(out.rows[0], ['ABCDEFG']);
});

test('a short line still produces a cell for every column', () => {
  const lines = ['AAAA BBBB CCCC', 'DD'];
  const out = F.toRows(lines.join('\n'), { cuts: [5, 10] });
  assert.deepStrictEqual(out.rows[1], ['DD', '', '']);
});

test('a long line is cut at the last boundary and keeps the rest in the final cell', () => {
  const lines = ['AAAA BBBB CCCC DDDD'];
  const out = F.toRows(lines.join('\n'), { cuts: [5, 10] });
  assert.deepStrictEqual(out.rows[0], ['AAAA', 'BBBB', 'CCCC DDDD']);
});

test('tabs count as four spaces so columns line up', () => {
  const lines = ['A\tB'];
  const out = F.toRows(lines.join('\n'), { cuts: [4] });
  assert.deepStrictEqual(out.rows[0], ['A', 'B']);
});

test('trimming can be turned off to keep the padding', () => {
  const lines = ['AA  BB'];
  const out = F.toRows(lines.join('\n'), { cuts: [4], trim: false });
  assert.deepStrictEqual(out.rows[0], ['AA  ', 'BB']);
});

test('blank lines in the middle are kept as empty rows', () => {
  const lines = ['AA BB', '', 'CC DD'];
  const out = F.toRows(lines.join('\n'), { cuts: [3] });
  assert.strictEqual(out.rows.length, 3);
  assert.deepStrictEqual(out.rows[1], ['', '']);
});

test('empty input gives no rows at all', () => {
  const out = F.toRows('');
  assert.deepStrictEqual(out.rows, []);
  assert.strictEqual(out.lines, 0);
});

test('the csv escapes a value that contains a comma', () => {
  const rows = [['a,b', 'c'], ['d', 'e']];
  assert.strictEqual(F.toCsv(rows), '"a,b",c\nd,e');
});

test('the csv escapes a quote inside a value', () => {
  const rows = [['said "hi"']];
  assert.strictEqual(F.toCsv(rows), '"said ""hi"""');
});

test('the ruler lines up with the text', () => {
  const ruler = F.ruler(23);
  assert.strictEqual(ruler.units.length, 23);
  assert.strictEqual(ruler.tens.length, 23);
  assert.strictEqual(ruler.tens.charAt(0), '0');
  assert.strictEqual(ruler.tens.charAt(10), '1');
  assert.strictEqual(ruler.units.charAt(10), '0');
});

test('ranges cover the whole line with no gap and no overlap', () => {
  assert.deepStrictEqual(F.rangesFromCuts([5, 10], 14), [[0, 5], [5, 10], [10, 14]]);
});

test('cuts given out of order are sorted before use', () => {
  const lines = ['AAAA BBBB CCCC'];
  const out = F.toRows(lines.join('\n'), { cuts: [10, 5] });
  assert.deepStrictEqual(out.rows[0], ['AAAA', 'BBBB', 'CCCC']);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = F.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = F.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
