/* Holy Covenant Church: sermons page.
   Reads the sermon list that GitHub copies from Yet Another Sermon Host every hour
   (data/sermons.json), then shows the chosen or latest sermon with a player,
   labelled filters, and the full list. */
(function () {
  var doc = document;
  var cfg = window.HCC || {};
  var root = doc.getElementById("sermons-app");
  if (!root) return;

  var BOOKS = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Songs","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"];
  var MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var PAGE = 12;

  function make(tag, cls, text) {
    var el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function $(id) { return doc.getElementById(id); }

  /* ---------- small helpers ---------- */
  function niceDate(iso) {
    var p = iso.split("-");
    return MONTHS[+p[1] - 1] + " " + (+p[2]) + ", " + p[0];
  }
  function shortDate(iso) {
    var p = iso.split("-");
    return MONTHS[+p[1] - 1].slice(0, 3) + " " + (+p[2]) + ", " + p[0];
  }
  function minutes(sec) { return sec ? Math.round(sec / 60) + " min" : ""; }
  function heading(s) { return s.title.replace(/\s+-\s+[^-]+$/, "").trim() || s.title; }
  function passage(s) {
    if (s.passages && s.passages.length) return s.passages.join("; ");
    var names = BOOKS.concat(["Psalm", "Song of Solomon"]).sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < names.length; i++) {
      var m = s.title.match(new RegExp("\\b" + names[i] + "\\s\\d+(?::[\\d:\\-\u2013]+)?"));
      if (m) return m[0];
    }
    return "";
  }
  function bookOf(s) {
    var ref = passage(s);
    var m = ref.match(/^(\d?\s?[A-Za-z]+(?: of [A-Za-z]+)?)\s\d/);
    if (!m) return "";
    var b = m[1].replace(/\s+/g, " ");
    if (b === "Psalm") b = "Psalms";
    if (b === "Song of Solomon") b = "Song of Songs";
    return b;
  }
  function esvUrl(ref) {
    return "https://www.esv.org/" + encodeURIComponent(ref.replace(/\s+/g, " ").trim()).replace(/%20/g, "+").replace(/%3A/gi, ":").replace(/%2C/gi, ",") + "/";
  }
  function refNode(ref) {
    if (!ref) return doc.createTextNode("");
    var a = make("a", "", ref);
    a.href = esvUrl(ref.split(";")[0]);
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }
  var ELDERS = cfg.elders || [];
  function elderFor(name) {
    var n = (name || "").toLowerCase();
    for (var i = 0; i < ELDERS.length; i++) {
      if (n.indexOf(ELDERS[i].name.toLowerCase()) >= 0) return ELDERS[i];
    }
    return null;
  }
  function preachersNode(names) {
    var span = make("span", "who");
    (names || []).forEach(function (n, i) {
      if (i) span.appendChild(doc.createTextNode(" & "));
      var e = elderFor(n);
      if (e) {
        var a = make("a", "", n);
        a.href = "leadership.html#" + e.id;
        span.appendChild(a);
      } else span.appendChild(doc.createTextNode(n));
    });
    return span;
  }
  function slug(t) { return (t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

  /* Pictures: the church's own series picture when one matches, then the one in YASH, then hcc.jpg. */
  function pictureChoices(s) {
    var folder = cfg.seriesFolder || "series-images/";
    var list = [];
    var first = slug((s.series || "").split(" ")[0]);
    var book = slug(bookOf(s));
    if (first) list.push(folder + first + ".jpg");
    if (book && book !== first) list.push(folder + book + ".jpg");
    if (s.image) list.push(s.image.replace(/width=\d+/, "width=800"));
    list.push(folder + (cfg.defaultImage || "hcc.jpg"));
    return list;
  }
  function picture(s) {
    var img = make("img");
    img.alt = "";
    img.decoding = "async";
    var choices = pictureChoices(s), i = 0;
    img.onerror = function () {
      i++;
      if (i < choices.length) img.src = choices[i];
      else img.parentNode && img.parentNode.classList.add("missing");
    };
    img.src = choices[0];
    return img;
  }

  /* ---------- state ---------- */
  var all = [];
  var shown = PAGE;
  var current = null;
  var els = {
    feature: $("sermon-feature"),
    q: $("f-search"), series: $("f-series"), preacher: $("f-preacher"),
    book: $("f-book"), year: $("f-year"),
    list: $("sermon-list"), count: $("sermon-count"), more: $("sermon-more"),
    clear: $("f-clear"), filters: $("sermon-filters")
  };

  function fill(select, values) {
    values.forEach(function (v) { var o = make("option", "", v); o.value = v; select.appendChild(o); });
  }

  /* ---------- the featured sermon and its player ---------- */
  function feature(s, play) {
    current = s;
    var box = els.feature;
    box.textContent = "";
    var pic = make("div", "sermon-pic");
    pic.appendChild(picture(s));
    box.appendChild(pic);

    var body = make("div", "sermon-body");
    if (s.series) body.appendChild(make("p", "eyebrow", s.series));
    body.appendChild(make("h2", "", heading(s)));
    var meta = make("p", "meta");
    meta.appendChild(preachersNode(s.preachers));
    meta.appendChild(doc.createTextNode(" · " + niceDate(s.date)));
    if (s.duration) meta.appendChild(doc.createTextNode(" · " + minutes(s.duration)));
    body.appendChild(meta);
    var ref = passage(s);
    if (ref) {
      var rp = make("p", "read");
      rp.appendChild(doc.createTextNode("Read "));
      rp.appendChild(refNode(ref));
      body.appendChild(rp);
    }
    if (s.description) body.appendChild(make("p", "note", s.description));

    if (s.audio) {
      var audio = make("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.src = s.audio;
      audio.setAttribute("aria-label", "Play " + heading(s));
      body.appendChild(audio);
      if (play) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); }
    }

    var tools = make("p", "tools");
    if (s.audio) {
      var dl = make("a", "", "Download");
      dl.href = s.audio;
      dl.setAttribute("download", "");
      tools.appendChild(dl);
    }
    var share = make("button", "linkish", "Copy link");
    share.type = "button";
    share.addEventListener("click", function () {
      var url = location.origin + location.pathname + "?id=" + s.id;
      var done = function () { share.textContent = "Link copied"; setTimeout(function () { share.textContent = "Copy link"; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { prompt("Copy this link:", url); });
      else prompt("Copy this link:", url);
    });
    tools.appendChild(share);
    body.appendChild(tools);
    box.appendChild(body);
    box.hidden = false;
    markCurrent();
  }

  /* ---------- filters and the list ---------- */
  function matches(s) {
    var q = els.q.value.trim().toLowerCase();
    if (els.series.value && s.series !== els.series.value) return false;
    if (els.preacher.value && (s.preachers || []).indexOf(els.preacher.value) < 0) return false;
    if (els.book.value && bookOf(s) !== els.book.value) return false;
    if (els.year.value && s.date.slice(0, 4) !== els.year.value) return false;
    if (q) {
      var hay = [s.title, passage(s), s.series, (s.preachers || []).join(" "), s.description, niceDate(s.date)].join(" ").toLowerCase();
      var words = q.split(/\s+/);
      for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
    }
    return true;
  }
  function filtering() {
    return !!(els.q.value.trim() || els.series.value || els.preacher.value || els.book.value || els.year.value);
  }

  function renderList() {
    var hits = all.filter(matches);
    els.list.textContent = "";
    hits.slice(0, shown).forEach(function (s) {
      var li = make("li");
      li.dataset.id = s.id;
      var btn = make("button", "play");
      btn.type = "button";
      btn.setAttribute("aria-label", "Listen to " + heading(s));
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
      btn.addEventListener("click", function () { choose(s, true); });
      li.appendChild(btn);

      var main = make("div", "t");
      var a = make("a", "", heading(s));
      a.href = "?id=" + s.id;
      a.addEventListener("click", function (ev) { ev.preventDefault(); choose(s, false); });
      main.appendChild(a);
      if (s.series) main.appendChild(make("small", "", s.series));
      li.appendChild(main);

      var side = make("div", "p");
      side.appendChild(preachersNode(s.preachers));
      side.appendChild(make("span", "d", shortDate(s.date)));
      li.appendChild(side);
      els.list.appendChild(li);
    });
    var n = hits.length;
    els.count.textContent = filtering()
      ? (n === 1 ? "1 sermon found" : n + " sermons found")
      : all.length + " sermons";
    els.more.hidden = n <= shown;
    els.clear.hidden = !filtering();
    if (!n) els.list.appendChild(make("li", "none", "No sermons match. Try clearing the filters."));
    markCurrent();
  }
  function markCurrent() {
    var items = els.list.querySelectorAll("li[data-id]");
    for (var i = 0; i < items.length; i++) {
      var on = current && items[i].dataset.id === String(current.id);
      items[i].classList.toggle("on", !!on);
      if (on) items[i].setAttribute("aria-current", "true"); else items[i].removeAttribute("aria-current");
    }
  }

  function choose(s, play) {
    feature(s, play);
    try { history.replaceState(null, "", "?id=" + s.id); } catch (e) {}
    var top = els.feature.getBoundingClientRect().top + window.pageYOffset - 110;
    window.scrollTo({ top: top, behavior: "smooth" });
  }

  function start(data) {
    all = (data || []).filter(function (s) { return s && s.id && s.date; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.time < b.time ? 1 : -1); });
    if (!all.length) return fail();

    var series = [], seen = {};
    all.forEach(function (s) { if (s.series && !seen[s.series]) { seen[s.series] = 1; series.push(s.series); } });
    fill(els.series, series);

    var pcount = {};
    all.forEach(function (s) { (s.preachers || []).forEach(function (p) { pcount[p] = (pcount[p] || 0) + 1; }); });
    var preachers = Object.keys(pcount).sort(function (a, b) {
      var ea = elderFor(a) ? 0 : 1, eb = elderFor(b) ? 0 : 1;
      if (ea !== eb) return ea - eb;
      return a.split(" ").pop().localeCompare(b.split(" ").pop());
    });
    fill(els.preacher, preachers);

    var books = {};
    all.forEach(function (s) { var b = bookOf(s); if (b) books[b] = 1; });
    fill(els.book, Object.keys(books).sort(function (a, b) {
      var ia = BOOKS.indexOf(a), ib = BOOKS.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    }));

    var years = {};
    all.forEach(function (s) { years[s.date.slice(0, 4)] = 1; });
    fill(els.year, Object.keys(years).sort().reverse());

    var want = new URLSearchParams(location.search).get("id");
    var pick = null;
    if (want) for (var i = 0; i < all.length; i++) if (String(all[i].id) === want) pick = all[i];
    feature(pick || all[0], false);

    [els.series, els.preacher, els.book, els.year].forEach(function (el) {
      el.addEventListener("change", function () { shown = PAGE; renderList(); });
    });
    var timer;
    els.q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(function () { shown = PAGE; renderList(); }, 150); });
    els.clear.addEventListener("click", function () {
      els.q.value = ""; els.series.value = ""; els.preacher.value = ""; els.book.value = ""; els.year.value = "";
      shown = PAGE; renderList(); els.q.focus();
    });
    els.more.addEventListener("click", function () { shown += PAGE; renderList(); });
    els.filters.addEventListener("submit", function (ev) { ev.preventDefault(); });

    root.classList.remove("waiting");
    renderList();
  }

  function fail() {
    root.classList.remove("waiting");
    root.textContent = "";
    var p = make("p", "center", "Sermons are not available right now. Please try again a little later.");
    root.appendChild(p);
  }

  /* The copy GitHub keeps in the repository is read straight from GitHub so a new
     sermon appears within the hour; the copy published with the site is the backup. */
  function load(urls) {
    if (!urls.length) return fail();
    fetch(urls[0], { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(start)
      .catch(function () { load(urls.slice(1)); });
  }
  var sources = [];
  if (location.protocol !== "file:" && cfg.sermonsLive) sources.push(cfg.sermonsLive);
  sources.push("data/sermons.json");
  load(sources);
})();
