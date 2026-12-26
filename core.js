/* Turning fixed-width text into a CSV, with the column boundaries worked out from the text itself. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FIXEDWIDTH = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function splitLines(text) {
    return String(text == null ? '' : text)
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(function (line, index, all) {
        return line.trim() !== '' || (index > 0 && index < all.length - 1);
      });
  }

  // Works out where the columns are: a position is a boundary when every line that is long enough has a space there.
  function detectBoundaries(lines, options) {
    options = options || {};
    var minGap = options.minGap === undefined ? 1 : options.minGap;
    var usable = lines.filter(function (line) { return line.trim() !== ''; });
    if (!usable.length) return [];

    var width = usable.reduce(function (max, line) { return Math.max(max, line.length); }, 0);
    var open = [];
    for (var c = 0; c < width; c++) {
      var blank = usable.every(function (line) { return line.length <= c || line.charAt(c) === ' ' || line.charAt(c) === '\t'; });
      open.push(blank);
    }

    // Every run of blank columns is a gap; the cut goes in the middle of the run.
    var cuts = [];
    var runStart = -1;
    for (var i = 0; i <= width; i++) {
      var isBlank = i < width ? open[i] : false;
      if (isBlank && runStart === -1) runStart = i;
      if (!isBlank && runStart !== -1) {
        var length = i - runStart;
        if (length >= minGap && runStart > 0) {
          cuts.push(Math.floor((runStart + i) / 2));
        }
        runStart = -1;
      }
    }
    return cuts;
  }

  function boundariesFromWidths(widths) {
    var cuts = [];
    var position = 0;
    widths.forEach(function (width, index) {
      position += Number(width);
      if (index < widths.length - 1) cuts.push(position);
    });
    return cuts;
  }

  function rangesFromCuts(cuts, width) {
    var sorted = cuts.slice().sort(function (a, b) { return a - b; });
    var ranges = [];
    var start = 0;
    sorted.forEach(function (cut) {
      if (cut > start) { ranges.push([start, cut]); start = cut; }
    });
    ranges.push([start, Math.max(width, start)]);
    return ranges;
  }

  function splitLine(line, cuts, options) {
    options = options || {};
    var text = String(line == null ? '' : line).replace(/\t/g, '    ');
    var ranges = rangesFromCuts(cuts, text.length);
    return ranges.map(function (range) {
      var cell = text.slice(range[0], range[1]);
      return options.trim === false ? cell : cell.trim();
    });
  }

  function toRows(text, options) {
    options = options || {};
    var lines = splitLines(text);
    if (!lines.length) return { rows: [], cuts: [], lines: 0 };
    var cuts = options.cuts && options.cuts.length ? options.cuts : detectBoundaries(lines, options);
    var rows = lines.map(function (line) { return splitLine(line, cuts, options); });
    return { rows: rows, cuts: cuts, lines: lines.length };
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var value = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
      }).join(',');
    }).join('\n');
  }

  // A ruler for the preview: tens and units, so a person can see where a cut lands.
  function ruler(width) {
    var tens = '';
    var units = '';
    for (var i = 0; i < width; i++) {
      tens += i % 10 === 0 ? String(Math.floor(i / 10) % 10) : ' ';
      units += String(i % 10);
    }
    return { tens: tens, units: units };
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    splitLines: splitLines,
    detectBoundaries: detectBoundaries,
    boundariesFromWidths: boundariesFromWidths,
    rangesFromCuts: rangesFromCuts,
    splitLine: splitLine,
    toRows: toRows,
    toCsv: toCsv,
    ruler: ruler,
    decodeBytes: decodeBytes
  };
});
