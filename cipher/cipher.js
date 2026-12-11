/* Vigenère Converter: secret code in, secret code out, entirely in this page.
   Nothing is sent anywhere (the page's Content-Security-Policy blocks all
   network requests from scripts) and nothing is saved: no cookies, no
   localStorage. Closing or reloading the tab forgets the text and the keyword. */
(function (root) {
  'use strict';

  var A = 65, a = 97;

  function keyShifts(key) {
    var out = [];
    for (var i = 0; i < key.length; i++) {
      var c = key.charCodeAt(i);
      if (c >= A && c < A + 26) out.push(c - A);
      else if (c >= a && c < a + 26) out.push(c - a);
    }
    return out;
  }

  /* Shifts A-Z and a-z only. Case is kept. Every other character (spaces,
     digits, punctuation, accented letters, emoji) passes through unchanged
     and does not use up a keyword letter, which matches the paper method. */
  function vigenere(text, key, decode) {
    var shifts = keyShifts(key);
    if (!shifts.length) return text;
    var out = '', k = 0, dir = decode ? -1 : 1;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i), base = -1;
      if (c >= A && c < A + 26) base = A;
      else if (c >= a && c < a + 26) base = a;
      if (base < 0) { out += text.charAt(i); continue; }
      var s = shifts[k++ % shifts.length];
      out += String.fromCharCode(base + ((c - base + dir * s + 26) % 26));
    }
    return out;
  }

  /* Classic paper style: letters only, capitals, blocks of five. */
  function classic(text) {
    var letters = text.toUpperCase().replace(/[^A-Z]/g, '');
    var groups = letters.match(/.{1,5}/g) || [];
    var lines = [];
    for (var i = 0; i < groups.length; i += 10) lines.push(groups.slice(i, i + 10).join(' '));
    return lines.join('\n');
  }

  var api = { vigenere: vigenere, classic: classic, keyShifts: keyShifts };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.Vigenere = api;
})(this);

(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  var CJ = window.Vigenere;

  var $ = function (id) { return document.getElementById(id); };
  var key = $('key'), input = $('input'), output = $('output'),
      classicBox = $('classic'), classicRow = $('classic-row'),
      status = $('status'), inLabel = $('input-label'), outLabel = $('output-label'),
      copyBtn = $('copy'), useBtn = $('use'), clearBtn = $('clear'),
      showKey = $('show-key'), grid = $('grid'), gridKey = $('grid-key');
  var modeBtns = document.querySelectorAll('[data-mode]');
  var mode = 'encode';

  function setMode(m) {
    mode = m;
    for (var i = 0; i < modeBtns.length; i++) {
      var on = modeBtns[i].getAttribute('data-mode') === m;
      modeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    document.body.classList.toggle('decoding', m === 'decode');
    inLabel.textContent = m === 'encode' ? 'Your words' : 'Coded text';
    outLabel.textContent = m === 'encode' ? 'Coded text' : 'Your words';
    input.placeholder = m === 'encode'
      ? 'Type or paste your text here.'
      : 'Paste the coded text here.';
    classicRow.hidden = m === 'decode';
    update();
  }

  function update() {
    var shifts = CJ.keyShifts(key.value);
    var text = input.value;
    if (!shifts.length) {
      output.value = '';
      status.textContent = text ? 'Enter a keyword to see the result.' : '';
    } else {
      var res = CJ.vigenere(text, key.value, mode === 'decode');
      if (mode === 'encode' && classicBox.checked) res = CJ.classic(res);
      output.value = res;
      status.textContent = '';
    }
    copyBtn.disabled = useBtn.disabled = !output.value;
    drawGridKey(shifts);
  }

  function flash(msg) {
    status.textContent = msg;
    clearTimeout(flash.t);
    flash.t = setTimeout(function () { if (status.textContent === msg) status.textContent = ''; }, 2500);
  }

  function copy() {
    var text = output.value;
    if (!text) return;
    var done = function () { flash('Copied. Paste it wherever you like.'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
    function fallback() {
      output.focus(); output.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { flash('Select the text and copy it by hand.'); }
    }
  }

  /* The kid-on-paper grid (tabula recta). Rows for the keyword's letters are
     marked so you can check a letter by hand. */
  function buildGrid() {
    var L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    var html = '<thead><tr><th scope="col"></th>';
    for (var c = 0; c < 26; c++) html += '<th scope="col">' + L[c] + '</th>';
    html += '</tr></thead><tbody>';
    for (var r = 0; r < 26; r++) {
      html += '<tr data-row="' + r + '"><th scope="row">' + L[r] + '</th>';
      for (var j = 0; j < 26; j++) html += '<td>' + L[(r + j) % 26] + '</td>';
      html += '</tr>';
    }
    grid.innerHTML = html + '</tbody>';
  }
  function drawGridKey(shifts) {
    var rows = grid.querySelectorAll('tr[data-row]'), used = {};
    for (var i = 0; i < shifts.length; i++) used[shifts[i]] = true;
    for (var r = 0; r < rows.length; r++) rows[r].classList.toggle('key-row', !!used[r]);
    gridKey.textContent = shifts.length
      ? 'Rows marked for your keyword: ' + shifts.map(function (s) { return String.fromCharCode(65 + s); }).join(' ')
      : 'Enter a keyword to mark its rows.';
  }

  for (var i = 0; i < modeBtns.length; i++) {
    modeBtns[i].addEventListener('click', function () { setMode(this.getAttribute('data-mode')); });
  }
  key.addEventListener('input', update);
  input.addEventListener('input', update);
  classicBox.addEventListener('change', update);
  copyBtn.addEventListener('click', copy);
  useBtn.addEventListener('click', function () {
    input.value = output.value;
    setMode(mode === 'encode' ? 'decode' : 'encode');
    input.focus();
  });
  clearBtn.addEventListener('click', function () {
    input.value = ''; key.value = ''; update(); key.focus();
    flash('Cleared.');
  });
  showKey.addEventListener('change', function () { key.type = showKey.checked ? 'text' : 'password'; });

  buildGrid();
  setMode('encode');
})();
