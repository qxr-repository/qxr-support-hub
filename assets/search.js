/* QXR Support Hub – shared type-ahead search over the KB indexes in /data.
   QXR.search({form, input, box, sources:[{url, label, color, newTab}], footer, onSubmit(q)})
   QXR.loadIndex(url, label) -> Promise<array>  (cached; also used for live category counts) */
(function (w) {
  var cache = {};
  function loadIndex(url, label) {
    if (!cache[url]) {
      cache[url] = fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        d.forEach(function (a) {
          a.p = label; a._t = a.t.toLowerCase(); a._c = (a.c || '').toLowerCase();
          a._d = (a.d || '').toLowerCase(); a._b = (a.b || '').toLowerCase();
        });
        return d;
      }).catch(function (e) { console.warn('Index load failed', url, e); return []; });
    }
    return cache[url];
  }
  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rx(t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function hl(text, toks) {
    var h = esc(text);
    toks.forEach(function (t) { if (t.length > 1) h = h.replace(new RegExp('(' + rx(esc(t)) + ')', 'gi'), '<mark>$1</mark>'); });
    return h;
  }
  function snippet(a, toks) {
    var i = -1;
    for (var k = 0; k < toks.length && i < 0; k++) i = a._b.indexOf(toks[k]);
    if (i < 0) return a.d || a.b.slice(0, 140);
    var st = Math.max(0, i - 50);
    return (st ? '…' : '') + a.b.slice(st, st + 150) + '…';
  }
  function score(a, toks) {
    var s = 0;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i], m = 0;
      if (a._t.indexOf(t) === 0) m = 12;
      else if (new RegExp('\\b' + rx(t)).test(a._t)) m = 10;
      else if (a._t.indexOf(t) >= 0) m = 6;
      else if (a._c.indexOf(t) >= 0) m = 4;
      else if (a._d.indexOf(t) >= 0) m = 3;
      else if (a._b.indexOf(t) >= 0) m = 1;
      if (!m) return 0;
      s += m;
    }
    return s;
  }
  function search(o) {
    var form = document.getElementById(o.form), input = document.getElementById(o.input), box = document.getElementById(o.box);
    var idx = [], results = [], active = -1, multi = o.sources.length > 1, byLabel = {};
    o.sources.forEach(function (s) { byLabel[s.label] = s; });
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', o.box); input.setAttribute('autocomplete', 'off');
    box.setAttribute('role', 'listbox'); box.className = 'qxs-box'; box.hidden = true;
    Promise.all(o.sources.map(function (s) { return loadIndex(s.url, s.label); })).then(function (lists) {
      idx = [].concat.apply([], lists);
      if (document.activeElement === input && input.value.trim()) render(input.value.trim());
    });
    function close() { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
    function render(q) {
      var toks = q.toLowerCase().split(/\s+/).filter(Boolean);
      if (!toks.length || q.length < 2) { close(); return; }
      results = idx.map(function (a) { return { a: a, s: score(a, toks) }; })
        .filter(function (r) { return r.s > 0; }).sort(function (x, y) { return y.s - x.s; }).slice(0, 8);
      active = -1;
      var foot = '<div class="qxs-foot">' + esc(o.footer || 'Press Enter to see all results') + '</div>';
      if (!results.length) {
        box.innerHTML = '<div class="qxs-foot">No quick matches. ' + esc(o.footer || 'Press Enter to search the knowledge base') + '.</div>';
      } else {
        box.innerHTML = results.map(function (r, i) {
          var s = byLabel[r.a.p] || {};
          return '<a class="qxs-item" role="option" id="' + o.box + '-' + i + '" aria-selected="false" href="' + esc(r.a.u) + '"' +
            (s.newTab ? ' target="_blank" rel="noopener"' : '') + '><div class="qxs-t">' + hl(r.a.t, toks) + '</div><div class="qxs-m">' +
            (multi ? '<span class="qxs-tag" style="background:' + s.color + '">' + esc(r.a.p) + '</span>' : '') +
            '<span>' + esc(r.a.c) + '</span></div><div class="qxs-s">' + hl(snippet(r.a, toks), toks) + '</div></a>';
        }).join('') + foot;
      }
      box.hidden = false; input.setAttribute('aria-expanded', 'true');
    }
    function move(d) {
      var items = box.querySelectorAll('.qxs-item');
      if (!items.length) return;
      active = (active + d + items.length) % items.length;
      items.forEach(function (el, i) { el.setAttribute('aria-selected', i === active); });
      items[active].scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', o.box + '-' + active);
    }
    function open(a) { var s = byLabel[a.p] || {}; if (s.newTab) w.open(a.u, '_blank', 'noopener'); else w.location.href = a.u; }
    input.addEventListener('input', function () { render(input.value.trim()); });
    input.addEventListener('focus', function () { if (input.value.trim()) render(input.value.trim()); });
    input.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Escape') { close(); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); open(results[active].a); }
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); close(); o.onSubmit(input.value.trim()); });
    document.addEventListener('click', function (e) { if (!form.contains(e.target)) close(); });
  }
  var QX_SEARCH = 'https://www.qumulex.com/kb/kb-search-results?type=KNOWLEDGE_ARTICLE&groupId=199600904293&q=';
  var RS_KB = 'https://support.rosslaresecurity.com/portal/en/kb/';
  w.QXR = {
    search: search, loadIndex: loadIndex,
    qumulexSearch: function (q) { w.location.href = q ? QX_SEARCH + encodeURIComponent(q) : 'https://www.qumulex.com/kb'; },
    rosslareSearch: function (q) { w.open(q ? RS_KB + 'search/' + encodeURIComponent(q) : RS_KB + 'knowledge-base', '_blank', 'noopener'); },
    QUMULEX: { url: 'data/qumulex-kb-index.json', label: 'Qumulex', color: '#1A56C4', newTab: false },
    ROSSLARE: { url: 'data/rosslare-kb-index.json', label: 'Rosslare', color: '#B4232C', newTab: true }
  };
})(window);
