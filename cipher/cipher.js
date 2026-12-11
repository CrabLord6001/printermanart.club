/* Vigenère Converter. Runs entirely in this page: no network requests, no
   cookies, no storage. Closing or reloading forgets the text and keyword.

   Classic paper style only: the ciphertext is capitals in blocks of five.
   Anything not in the grid's alphabet (spaces, punctuation, and so on) is
   left out, and does not use up a key letter. */
(function () {
  'use strict';
  var AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', DIGITS = '0123456789';

  /* ---------- Alphabet ---------- */
  function uniq(str) {
    var out = '', seen = {};
    for (var ch of str.toUpperCase()) {
      if (/\s/.test(ch) || seen[ch]) continue;
      seen[ch] = true; out += ch;
    }
    return out;
  }
  function makeAlphabet(preset, word, custom) {
    if (preset === 'az09') return AZ + DIGITS;
    if (preset === 'mixed') return uniq(word.toUpperCase().replace(/[^A-Z]/g, '') + AZ);
    if (preset === 'custom') { var c = uniq(custom); return Array.from(c).length >= 2 ? c : AZ; }
    return AZ;
  }

  /* ---------- Cipher ---------- */
  function indexer(alpha) {
    var map = {}, chars = Array.from(alpha);
    chars.forEach(function (ch, i) { map[ch] = i; });
    return { chars: chars, n: chars.length, at: function (ch) { var i = map[ch.toUpperCase()]; return i === undefined ? -1 : i; } };
  }
  function keyShifts(key, A) {
    var out = [];
    for (var ch of key) { var i = A.at(ch); if (i >= 0) out.push(i); }
    return out;
  }
  /* Returns the result (no grouping) plus one step per character used. */
  function run(text, shifts, decode, A) {
    var out = '', steps = [], k = 0, n = A.n;
    for (var ch of text) {
      var i = A.at(ch);
      if (i < 0 || !shifts.length) continue;
      var s = shifts[k++ % shifts.length];
      var r = decode ? (i - s + n) % n : (i + s) % n;
      out += A.chars[r];
      // On the grid: row = key letter, column = plaintext, cell = ciphertext.
      steps.push({ ch: A.chars[i], out: A.chars[r], key: s, plain: decode ? r : i });
    }
    return { text: out, steps: steps };
  }
  function blocks(text) {
    var chars = Array.from(text), g = [], lines = [];
    for (var i = 0; i < chars.length; i += 5) g.push(chars.slice(i, i + 5).join(''));
    for (var j = 0; j < g.length; j += 10) lines.push(g.slice(j, j + 10).join(' '));
    return lines.join('\n');
  }

  /* ---------- Page ---------- */
  var TILE_LIMIT = 1500;
  var $ = function (id) { return document.getElementById(id); };
  var key = $('key'), input = $('input'), output = $('output'), tiles = $('tiles'),
      grid = $('grid'), readout = $('readout'), status = $('status'),
      copyBtn = $('copy'), useBtn = $('use'), playBtn = $('play'),
      preset = $('alpha-preset'), word = $('alpha-word'), custom = $('alpha-custom');
  var modeBtns = document.querySelectorAll('[data-mode]');
  var mode = 'encode', A = indexer(AZ), steps = [], cells = [], rowHeads = [], colHeads = [], lit = [], litTile = null, playing = null;
  var defaultReadout = readout.innerHTML;

  function buildGrid() {
    grid.textContent = ''; cells = []; rowHeads = []; colHeads = []; lit = [];
    var n = A.n, thead = document.createElement('thead'), tr = document.createElement('tr');
    tr.appendChild(document.createElement('th')).textContent = 'key';
    for (var c = 0; c < n; c++) { var th = document.createElement('th'); th.scope = 'col'; th.textContent = A.chars[c]; tr.appendChild(th); colHeads.push(th); }
    thead.appendChild(tr); grid.appendChild(thead);
    var tb = document.createElement('tbody');
    for (var r = 0; r < n; r++) {
      var row = document.createElement('tr'), h = document.createElement('th');
      h.scope = 'row'; h.textContent = A.chars[r]; row.appendChild(h); rowHeads.push(h); cells.push([]);
      for (var j = 0; j < n; j++) {
        var td = document.createElement('td'); td.textContent = A.chars[(r + j) % n];
        td.dataset.r = r; td.dataset.c = j; row.appendChild(td); cells[r].push(td);
      }
      tb.appendChild(row);
    }
    grid.appendChild(tb);
    grid.classList.toggle('big', n > 26);
  }

  function clearLit() {
    for (var i = 0; i < lit.length; i++) lit[i].className = '';
    lit = [];
    if (litTile) { litTile.classList.remove('on'); litTile = null; }
  }
  function mark(el, cls) { el.className = cls; lit.push(el); }
  function esc(ch) { return ch.replace(/[&<>"']/g, function (m) { return '&#' + m.charCodeAt(0) + ';'; }); }

  /* Light the key row up to the crossing and the plaintext column down to it. */
  function show(r, c) {
    clearLit();
    for (var j = 0; j <= c; j++) mark(cells[r][j], 'kr');
    for (var i = 0; i < r; i++) mark(cells[i][c], 'pc');
    mark(cells[r][c], 'hit'); mark(rowHeads[r], 'on'); mark(colHeads[c], 'on');
    var p = esc(A.chars[c]), k = esc(A.chars[r]), x = esc(A.chars[(r + c) % A.n]);
    readout.innerHTML = mode === 'encode'
      ? 'Plaintext <b>' + p + '</b> (column) + key <b>' + k + '</b> (row) = ciphertext <b>' + x + '</b>'
      : 'Ciphertext <b>' + x + '</b> sits in key row <b>' + k + '</b> under column <b>' + p + '</b>, so it decodes to <b>' + p + '</b>';
  }
  function showStep(idx, tileEl) {
    var s = steps[idx]; if (!s) return;
    show(s.key, s.plain);
    if (tileEl) { litTile = tileEl; tileEl.classList.add('on'); }
  }

  function drawTiles() {
    tiles.textContent = '';
    var frag = document.createDocumentFragment(), n = Math.min(steps.length, TILE_LIMIT);
    for (var i = 0; i < n; i++) {
      var s = steps[i];
      if (i && i % 5 === 0) { var g = document.createElement('span'); g.className = 'gap'; frag.appendChild(g); }
      var el = document.createElement('button'); el.type = 'button'; el.className = 'tile'; el.dataset.i = i;
      el.innerHTML = '<span class="t-in"></span><span class="t-key"></span><span class="t-out"></span>';
      el.children[0].textContent = s.ch; el.children[1].textContent = A.chars[s.key]; el.children[2].textContent = s.out;
      el.setAttribute('aria-label', s.ch + ' with key ' + A.chars[s.key] + ' becomes ' + s.out);
      frag.appendChild(el);
    }
    if (steps.length > TILE_LIMIT) {
      var more = document.createElement('span'); more.className = 'hint';
      more.textContent = '… the rest is converted, but only the first ' + TILE_LIMIT + ' characters are shown as tiles.';
      frag.appendChild(more);
    }
    tiles.appendChild(frag);
  }

  function update(follow) {
    if (playing) stopPlay();
    var shifts = keyShifts(key.value, A), res = run(input.value, shifts, mode === 'decode', A);
    steps = res.steps;
    var out = shifts.length ? (mode === 'encode' ? blocks(res.text) : res.text) : '';
    output.value = out;
    copyBtn.disabled = useBtn.disabled = !out;
    playBtn.disabled = !steps.length;
    status.textContent = (input.value && !shifts.length) ? 'Enter a keyword to see the result.' : '';
    drawTiles();
    clearLit();
    // Follow the character just typed so the grid moves as you write.
    if (follow && steps.length) {
      var before = 0;
      for (var ch of input.value.slice(0, input.selectionStart)) if (A.at(ch) >= 0) before++;
      var idx = Math.min(before, steps.length) - 1;
      if (idx >= 0) { showStep(idx, tiles.querySelector('[data-i="' + idx + '"]')); return; }
    }
    readout.innerHTML = defaultReadout;
  }

  function setAlphabet() {
    var p = preset.value;
    $('mixed-row').hidden = p !== 'mixed';
    $('custom-row').hidden = p !== 'custom';
    var alpha = makeAlphabet(p, word.value, custom.value);
    A = indexer(alpha);
    $('alpha-count').textContent = A.n;
    $('alpha-show').textContent = alpha;
    $('alpha-name').textContent = p === 'az' ? 'A–Z' : p === 'az09' ? 'A–Z and 0–9' : p === 'mixed' ? 'keyword-mixed' : 'your own (' + A.n + ')';
    buildGrid();
    update(false);
  }

  function setMode(m) {
    mode = m;
    for (var i = 0; i < modeBtns.length; i++) modeBtns[i].setAttribute('aria-pressed', modeBtns[i].dataset.mode === m ? 'true' : 'false');
    var enc = m === 'encode';
    $('input-label').textContent = enc ? 'Plaintext' : 'Ciphertext';
    $('output-label').textContent = enc ? 'Ciphertext' : 'Plaintext';
    $('legend').innerHTML = enc
      ? '<b class="lg-in">plaintext</b><b class="lg-key">key</b><b class="lg-out">ciphertext</b>'
      : '<b class="lg-in">ciphertext</b><b class="lg-key">key</b><b class="lg-out">plaintext</b>';
    input.placeholder = enc ? 'Type or paste your message here.' : 'Paste the ciphertext here.';
    update(false);
  }

  function startPlay() {
    var list = tiles.querySelectorAll('.tile'); if (!list.length) return;
    var i = 0;
    playBtn.innerHTML = '&#9632; Stop'; playBtn.setAttribute('aria-label', 'Stop playing');
    grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
    (function step() {
      if (i >= list.length) { stopPlay(); return; }
      var t = list[i++]; showStep(+t.dataset.i, t);
      var top = t.offsetTop - tiles.offsetTop;
      if (top < tiles.scrollTop || top > tiles.scrollTop + tiles.clientHeight - t.offsetHeight) tiles.scrollTop = top - 4;
      playing = setTimeout(step, 700);
    })();
  }
  function stopPlay() {
    clearTimeout(playing); playing = null;
    playBtn.innerHTML = '&#9654; Play'; playBtn.setAttribute('aria-label', 'Play the message across the grid');
  }

  function flash(msg) {
    status.textContent = msg; clearTimeout(flash.t);
    flash.t = setTimeout(function () { if (status.textContent === msg) status.textContent = ''; }, 2500);
  }
  function copy() {
    var text = output.value; if (!text) return;
    var done = function () { flash('Copied.'); };
    function fallback() {
      output.focus(); output.select();
      try { document.execCommand('copy') ? done() : flash('Select the text and copy it by hand.'); }
      catch (e) { flash('Select the text and copy it by hand.'); }
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  // Tiles: hover on a computer, tap on a phone, focus with the keyboard.
  function tileFrom(e) { return e.target.closest && e.target.closest('.tile'); }
  tiles.addEventListener('mouseover', function (e) { var t = tileFrom(e); if (t) showStep(+t.dataset.i, t); });
  tiles.addEventListener('focusin', function (e) { var t = tileFrom(e); if (t) showStep(+t.dataset.i, t); });
  tiles.addEventListener('click', function (e) {
    var t = tileFrom(e); if (!t) return;
    showStep(+t.dataset.i, t);
    var g = grid.getBoundingClientRect();
    if (g.bottom < 0 || g.top > window.innerHeight) grid.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  // Grid: hover or tap any square to see how it is made.
  function cellFrom(e) { return e.target.tagName === 'TD' ? e.target : null; }
  grid.addEventListener('mouseover', function (e) { var td = cellFrom(e); if (td) show(+td.dataset.r, +td.dataset.c); });
  grid.addEventListener('click', function (e) { var td = cellFrom(e); if (td) show(+td.dataset.r, +td.dataset.c); });

  for (var i = 0; i < modeBtns.length; i++) modeBtns[i].addEventListener('click', function () { setMode(this.dataset.mode); });
  key.addEventListener('input', function () { update(false); });
  input.addEventListener('input', function () { update(true); });
  preset.addEventListener('change', setAlphabet);
  word.addEventListener('input', setAlphabet);
  custom.addEventListener('input', setAlphabet);
  $('hide-key').addEventListener('change', function () { key.classList.toggle('masked', this.checked); });
  playBtn.addEventListener('click', function () { playing ? stopPlay() : startPlay(); });
  copyBtn.addEventListener('click', copy);
  useBtn.addEventListener('click', function () {
    input.value = output.value; setMode(mode === 'encode' ? 'decode' : 'encode'); input.focus();
  });
  $('clear').addEventListener('click', function () { input.value = ''; key.value = ''; update(false); key.focus(); flash('Cleared.'); });

  // Keep a copy on the device so it opens with no signal. The worker only
  // caches this page's own files; it never sees what you type.
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  setAlphabet();
  setMode('encode');
  window.__vig = { run: run, keyShifts: keyShifts, blocks: blocks, indexer: indexer, makeAlphabet: makeAlphabet }; // for testing
})();
