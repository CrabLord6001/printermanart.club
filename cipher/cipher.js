/* Vigenère Converter. Runs entirely in this page: no network requests, no
   cookies, no storage. Closing or reloading forgets the text and keyword. */
(function () {
  'use strict';
  var L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', TILE_LIMIT = 1500;

  function code(c) {
    var n = c.charCodeAt(0);
    if (n >= 65 && n <= 90) return { i: n - 65, up: true };
    if (n >= 97 && n <= 122) return { i: n - 97, up: false };
    return null;
  }
  function keyShifts(key) {
    var out = [];
    for (var i = 0; i < key.length; i++) { var c = code(key.charAt(i)); if (c) out.push(c.i); }
    return out;
  }
  /* Only A-Z and a-z change; case is kept. Everything else passes through
     and does not use up a keyword letter, as on paper. Returns the result
     plus one step per character so the page can draw tiles. */
  function run(text, shifts, decode) {
    var out = '', steps = [], k = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i), c = code(ch);
      if (!c || !shifts.length) { out += ch; steps.push({ ch: ch }); continue; }
      var s = shifts[k++ % shifts.length];
      var r = decode ? (c.i - s + 26) % 26 : (c.i + s) % 26;
      var o = c.up ? L[r] : L[r].toLowerCase();
      out += o;
      // On the grid: row = key letter, column = plain letter, cell = code letter.
      steps.push({ ch: ch, out: o, key: s, plain: decode ? r : c.i, coded: decode ? c.i : r });
    }
    return { text: out, steps: steps };
  }
  function classic(text) {
    var g = text.toUpperCase().replace(/[^A-Z]/g, '').match(/.{1,5}/g) || [], lines = [];
    for (var i = 0; i < g.length; i += 10) lines.push(g.slice(i, i + 10).join(' '));
    return lines.join('\n');
  }

  var $ = function (id) { return document.getElementById(id); };
  var key = $('key'), input = $('input'), output = $('output'), tiles = $('tiles'),
      grid = $('grid'), readout = $('readout'), classicBox = $('classic'), status = $('status'),
      copyBtn = $('copy'), useBtn = $('use'), playBtn = $('play'),
      keyCount = $('key-count'), keyStrength = $('key-strength');
  var modeBtns = document.querySelectorAll('[data-mode]');
  var mode = 'encode', steps = [], cells = [], rowHeads = [], colHeads = [], lit = [], litTile = null;
  var defaultReadout = readout.innerHTML, playing = null;
  var fmt = function (n) { return n.toLocaleString('en-US'); };

  /* Plain-language note on how far the keyphrase goes before it repeats. */
  function describeKey(shifts, textLetters) {
    keyCount.textContent = fmt(key.value.length) + ' / 2,000 characters, ' + fmt(shifts.length) + ' letters';
    if (!shifts.length || !textLetters) { keyStrength.textContent = ''; keyStrength.className = 'hint strength'; return; }
    var repeats = Math.ceil(textLetters / shifts.length) - 1, msg, cls;
    if (repeats <= 0) { msg = 'Your keyphrase is longer than your message, so it never repeats. That is much harder to crack.'; cls = 'good'; }
    else if (shifts.length < 8) { msg = 'Your ' + shifts.length + '-letter keyword repeats ' + fmt(repeats) + ' times over this message. Short repeating keywords are the easiest to crack.'; cls = 'weak'; }
    else { msg = 'Your keyphrase repeats ' + fmt(repeats) + (repeats === 1 ? ' time' : ' times') + ' over this message. Fewer repeats are harder to crack.'; cls = 'ok'; }
    keyStrength.textContent = msg; keyStrength.className = 'hint strength ' + cls;
  }

  /* Play: step through each letter tile and light it on the grid. */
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

  function buildGrid() {
    var thead = document.createElement('thead'), tr = document.createElement('tr');
    tr.appendChild(document.createElement('th')).textContent = 'key';
    for (var c = 0; c < 26; c++) { var th = document.createElement('th'); th.scope = 'col'; th.textContent = L[c]; tr.appendChild(th); colHeads.push(th); }
    thead.appendChild(tr); grid.appendChild(thead);
    var tb = document.createElement('tbody');
    for (var r = 0; r < 26; r++) {
      var row = document.createElement('tr'), h = document.createElement('th');
      h.scope = 'row'; h.textContent = L[r]; row.appendChild(h); rowHeads.push(h);
      cells.push([]);
      for (var j = 0; j < 26; j++) {
        var td = document.createElement('td'); td.textContent = L[(r + j) % 26];
        td.dataset.r = r; td.dataset.c = j; row.appendChild(td); cells[r].push(td);
      }
      tb.appendChild(row);
    }
    grid.appendChild(tb);
  }

  function clearLit() {
    for (var i = 0; i < lit.length; i++) lit[i].className = '';
    lit = [];
    if (litTile) { litTile.classList.remove('on'); litTile = null; }
  }
  function mark(el, cls) { el.className = cls; lit.push(el); }

  /* Light the key row from its label to the crossing, and the plain-letter
     column from its label down to the crossing. */
  function show(r, c) {
    clearLit();
    for (var j = 0; j <= c; j++) mark(cells[r][j], 'kr');
    for (var i = 0; i < r; i++) mark(cells[i][c], 'pc');
    mark(cells[r][c], 'hit'); mark(rowHeads[r], 'on'); mark(colHeads[c], 'on');
    var p = L[c], k = L[r], x = L[(r + c) % 26];
    readout.innerHTML = mode === 'encode'
      ? 'Your letter <b>' + p + '</b> (column) + key <b>' + k + '</b> (row) = code <b>' + x + '</b>'
      : 'Code <b>' + x + '</b> sits in key row <b>' + k + '</b> under column <b>' + p + '</b>, so it decodes to <b>' + p + '</b>';
  }
  function showStep(idx, tileEl) {
    var s = steps[idx]; if (!s || s.out === undefined) return;
    show(s.key, s.plain);
    if (tileEl) { litTile = tileEl; tileEl.classList.add('on'); }
  }

  function drawTiles() {
    tiles.textContent = '';
    var frag = document.createDocumentFragment(), n = Math.min(steps.length, TILE_LIMIT);
    for (var i = 0; i < n; i++) {
      var s = steps[i], el;
      if (s.out === undefined) {
        if (s.ch === '\n') el = document.createElement('span'), el.className = 'br';
        else if (/\s/.test(s.ch)) el = document.createElement('span'), el.className = 'gap';
        else el = document.createElement('span'), el.className = 'lit', el.textContent = s.ch;
      } else {
        el = document.createElement('button'); el.type = 'button'; el.className = 'tile'; el.dataset.i = i;
        var top = mode === 'encode' ? s.ch : s.ch, bottom = s.out;
        el.innerHTML = '<span class="t-in"></span><span class="t-key"></span><span class="t-out"></span>';
        el.children[0].textContent = top; el.children[1].textContent = L[s.key]; el.children[2].textContent = bottom;
        el.setAttribute('aria-label', top + ' with key ' + L[s.key] + ' becomes ' + bottom);
      }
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
    var shifts = keyShifts(key.value), res = run(input.value, shifts, mode === 'decode');
    steps = res.steps;
    var out = shifts.length ? res.text : '';
    if (out && mode === 'encode' && classicBox.checked) out = classic(out);
    output.value = out;
    copyBtn.disabled = useBtn.disabled = !out;
    var letters = 0; for (var n = 0; n < steps.length; n++) if (steps[n].out !== undefined) letters++;
    playBtn.disabled = !letters;
    describeKey(shifts, shifts.length ? letters : (input.value.match(/[A-Za-z]/g) || []).length);
    status.textContent = (input.value && !shifts.length) ? 'Enter a keyword to see the code.' : '';
    drawTiles();
    clearLit();
    // Follow the letter just typed so the grid moves as you write.
    if (follow && shifts.length) {
      for (var i = Math.min(input.selectionStart, steps.length) - 1; i >= 0; i--) {
        if (steps[i].out !== undefined) { showStep(i, tiles.querySelector('[data-i="' + i + '"]')); return; }
      }
    }
    readout.innerHTML = defaultReadout;
  }

  function setMode(m) {
    mode = m;
    for (var i = 0; i < modeBtns.length; i++) modeBtns[i].setAttribute('aria-pressed', modeBtns[i].dataset.mode === m ? 'true' : 'false');
    var enc = m === 'encode';
    $('input-label').textContent = enc ? 'Your words' : 'Coded text';
    $('output-label').textContent = enc ? 'Coded text' : 'Your words';
    $('legend').innerHTML = enc
      ? '<b class="lg-in">yours</b><b class="lg-key">key</b><b class="lg-out">code</b>'
      : '<b class="lg-in">code</b><b class="lg-key">key</b><b class="lg-out">yours</b>';
    input.placeholder = enc ? 'Type or paste your text here.' : 'Paste the coded text here.';
    $('classic-row').hidden = !enc;
    update(false);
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
  classicBox.addEventListener('change', function () { update(false); });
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

  buildGrid();
  setMode('encode');
  window.__vig = { run: run, keyShifts: keyShifts, classic: classic }; // for testing
})();
