(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'NAME        CITY        TOTAL',
    'Ana Ruiz    Lisbon      1240.50',
    'Ben Carter  Berlin       980.00',
    'Cara Diaz   Milan        500.25',
    'Dan Marsh   Amsterdam    730.10'
  ].join('\n');

  var state = { text: '', cuts: [], output: null, fileName: 'fixed' };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function cutsFromInput() {
    return $('cuts').value
      .split(/[,\s]+/)
      .map(function (item) { return Number(item); })
      .filter(function (number) { return !isNaN(number) && number > 0; })
      .sort(function (a, b) { return a - b; });
  }

  function render() {
    if (!state.text.trim()) {
      $('summary').textContent = 'Paste the fixed-width text and the columns appear here.';
      $('preview').innerHTML = '';
      $('raw').innerHTML = '';
      state.output = null;
      $('download').disabled = true;
      return;
    }

    var lines = FIXEDWIDTH.splitLines(state.text);
    var cuts = $('auto').checked ? FIXEDWIDTH.detectBoundaries(lines) : cutsFromInput();
    if ($('auto').checked) $('cuts').value = cuts.join(', ');

    var out = FIXEDWIDTH.toRows(state.text, { cuts: cuts, trim: $('trim').checked });
    var width = lines.reduce(function (max, line) { return Math.max(max, line.length); }, 0);
    var ruler = FIXEDWIDTH.ruler(Math.min(width, 200));

    var shown = lines.slice(0, 12).map(function (line) {
      return escapeHtml(line.slice(0, 200));
    }).join('\n');
    // The ruler is spaces and digits, so it has to keep its whitespace: a <pre>, not a div.
    $('raw').innerHTML = '<pre class="mono small" style="margin:0 0 8px;overflow-x:auto">' +
      escapeHtml(ruler.tens) + '\n' + escapeHtml(ruler.units) + '\n' + escapeHtml('-'.repeat(Math.min(width, 200))) +
      '</pre><pre class="mono small" style="margin:0;overflow-x:auto">' + shown + '</pre>';

    var rows = out.rows;
    $('summary').innerHTML = '<span class="count">' + rows.length + '</span> row' + (rows.length === 1 ? '' : 's') +
      ' and <span class="count">' + (rows[0] ? rows[0].length : 0) + '</span> column' + (rows[0] && rows[0].length === 1 ? '' : 's') +
      ', cut at ' + (cuts.length ? cuts.join(', ') : 'nothing yet') + '.';

    var html = '';
    var limit = Math.min(rows.length, 10);
    for (var r = 0; r < limit; r++) {
      var tag = r === 0 && $('first-header').checked ? 'th' : 'td';
      html += '<tr>' + rows[r].map(function (cell) {
        return '<' + tag + ' class="mono">' + escapeHtml(cell) + '</' + tag + '>';
      }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = rows.length > limit ? 'Showing the first ' + limit + ' rows. The download has all of them.' : '';
    state.output = FIXEDWIDTH.toCsv(rows);
    $('download').disabled = false;
  }

  function load(text, name) {
    state.text = text;
    if (name) state.fileName = name.replace(/\.(txt|csv|dat|prn)$/i, '');
    $('raw-text').value = text;
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('sample').addEventListener('click', function () {
    $('auto').checked = true;
    load(SAMPLE, 'sample-report.txt');
  });

  $('paste-go').addEventListener('click', function () {
    if (!$('raw-text').value.trim()) return;
    load($('raw-text').value, 'pasted.txt');
  });

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = FIXEDWIDTH.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });

  ['auto', 'trim', 'first-header'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      if (id === 'auto' && $(id).checked && state.text.trim()) {
        $('cuts').value = FIXEDWIDTH.detectBoundaries(FIXEDWIDTH.splitLines(state.text)).join(', ');
      }
      render();
    });
  });
  $('cuts').addEventListener('input', function () {
    if ($('auto').checked) $('auto').checked = false;
    render();
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob(['\uFEFF' + state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.text = '';
    state.output = null;
    $('raw-text').value = '';
    $('file').value = '';
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
