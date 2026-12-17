/* وصلها — تطبيق الطلبات (vanilla JS، بدون مكتبات) */
(function () {
  'use strict';

  var app = document.getElementById('app');
  var cartBarHost = document.getElementById('cartbar');
  var toastEl = document.getElementById('toast');
  var searchQuery = '';
  var activeCat = 'all';

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return Number(n).toLocaleString('en-US') + ' ج.م'; }
  function hasPrice(p) { return p !== null && p !== undefined && p !== '' && !isNaN(Number(p)) && Number(p) > 0; }
  function priceHtml(p) {
    return hasPrice(p)
      ? '<span class="price">' + money(p) + '</span>'
      : '<span class="price price--ask">السعر عند المحل</span>';
  }
  function store(id) { return STORES.filter(function (s) { return s.id === id; })[0] || null; }
  function catName(id) { var c = CATEGORIES.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; }
  function load(key, fallback) {
    try { var v = localStorage.getItem('fs_' + key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem('fs_' + key, JSON.stringify(val)); } catch (e) {}
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2600);
  }
  function nowMinutes() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function toMin(hhmm) { var p = hhmm.split(':'); return (+p[0]) * 60 + (+p[1]); }
  function isOpen(s) {
    if (!s.hours) return null;
    var from = toMin(s.hours.from), to = toMin(s.hours.to), n = nowMinutes();
    return from <= to ? (n >= from && n < to) : (n >= from || n < to);
  }
  function statusPill(s) {
    var o = isOpen(s);
    if (o === null) return '<span class="pill pill--closed">مواعيد بالاتصال</span>';
    return o ? '<span class="pill pill--open"><i class="dot"></i>مفتوح الآن</span>'
             : '<span class="pill pill--closed"><i class="dot"></i>مقفول حاليًا</span>';
  }
  function stars(s) {
    return s.rating ? '<span class="pill pill--star">★ ' + s.rating.toFixed(1) + '</span>' : '';
  }
  function waLink(number, text) {
    return 'https://wa.me/' + number + '?text=' + encodeURIComponent(text);
  }

  /* ---------- cart ---------- */
  var cart = load('cart', { storeId: null, lines: [] });
  function cartCount() { return cart.lines.reduce(function (a, l) { return a + l.qty; }, 0); }
  function cartTotal() { return cart.lines.reduce(function (a, l) { return a + (l.price || 0) * l.qty; }, 0); }
  function saveCart() { save('cart', cart); renderCartBar(); }
  function addLine(s, item, variant) {
    if (cart.storeId && cart.storeId !== s.id && cart.lines.length) {
      if (!confirm('سلتك فيها طلب من محل تاني. نبدأ سلة جديدة؟')) return;
      cart = { storeId: null, lines: [] };
    }
    cart.storeId = s.id;
    var vLabel = variant ? variant.l : '';
    var price = variant ? variant.p : item.p;
    var key = s.id + '|' + item.n + '|' + vLabel;
    var found = cart.lines.filter(function (l) { return l.key === key; })[0];
    if (found) found.qty += 1;
    else cart.lines.push({ key: key, name: item.n, variant: vLabel, price: price, qty: 1 });
    saveCart();
    toast('تمت الإضافة للسلة');
    render();
  }
  function addCustom(s, text, price) {
    if (cart.storeId && cart.storeId !== s.id && cart.lines.length) {
      if (!confirm('سلتك فيها طلب من محل تاني. نبدأ سلة جديدة؟')) return;
      cart = { storeId: null, lines: [] };
    }
    cart.storeId = s.id;
    cart.lines.push({ key: 'c' + Date.now(), name: text, variant: '', price: price || null, qty: 1, custom: true });
    saveCart();
    toast('تمت إضافة طلبك');
    location.hash = '#/cart';
  }
  function setQty(key, delta) {
    cart.lines = cart.lines.map(function (l) {
      if (l.key !== key) return l;
      l.qty += delta; return l;
    }).filter(function (l) { return l.qty > 0; });
    if (!cart.lines.length) cart.storeId = null;
    saveCart(); render();
  }

  /* ---------- views ---------- */

  /* ---------- تواريخ عربية مختصرة ---------- */
  var AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function arDate(iso) {
    var d = new Date((iso || '') + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    return d.getDate() + ' ' + AR_MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }
  /* المحلات كلها انضمت للكتالوج في نفس اليوم — التاريخ ده هو تاريخ الانضمام الفعلي */
  var ADDED = '2026-12-13';

  /* ---------- بانرات الإعلانات (بتتبدل لوحدها) ---------- */
  function initAds() {
    var track = document.getElementById('adTrack');
    if (!track) return;
    if (window.__adTimer) { clearInterval(window.__adTimer); window.__adTimer = null; }
    var dots = document.querySelectorAll('[data-dot]');
    var n = track.children.length;
    if (n < 2) return;
    var i = 0;
    function show(k) {
      i = (k + n) % n;
      track.style.transform = 'translateX(' + (-i * 100) + '%)';
      Array.prototype.forEach.call(dots, function (d, j) { d.classList.toggle('on', j === i); });
    }
    Array.prototype.forEach.call(dots, function (d, j) {
      d.addEventListener('click', function () { show(j); restart(); });
    });
    function restart() { clearInterval(window.__adTimer); window.__adTimer = setInterval(function () { show(i + 1); }, 5200); }
    var vp = document.getElementById('adVp');
    if (vp) {
      var sx = 0;
      vp.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
      vp.addEventListener('touchend', function (e) {
        var dx = (e.changedTouches[0] ? e.changedTouches[0].clientX : sx) - sx;
        if (Math.abs(dx) > 40) { show(i + (dx > 0 ? 1 : -1)); restart(); }
      }, { passive: true });
    }
    restart();
  }

  function viewHome() {
    var q = searchQuery.trim();
    var list = STORES.filter(function (s) {
      if (activeCat !== 'all' && s.cat !== activeCat) return false;
      if (!q) return true;
      var hay = [s.name, s.desc, s.address, catName(s.cat)].join(' ');
      if (s.menu) s.menu.forEach(function (g) { g.items.forEach(function (i) { hay += ' ' + i.n; }); });
      return hay.indexOf(q) !== -1;
    });
    var chips = CATEGORIES.map(function (c) {
      return '<button class="chip' + (c.id === activeCat ? ' is-on' : '') + '" data-cat="' + c.id + '">' +
        '<span>' + c.emoji + '</span>' + c.name + '</button>';
    }).join('');

    var B = window.WASALHA_BANNERS || [];
    var slides = B.map(function (b, i) {
      return '<a class="ad" href="#/s/' + b.store + '" aria-label="إعلان ' + esc(b.title) + '">' +
        (b.photo ? '<img src="' + esc(b.photo) + '" alt="' + esc(b.title) + '"' + (i ? ' loading="lazy"' : '') + '>' : '') +
        '<span class="ad__sh"></span><span class="ad__tag">إعلان</span>' +
        '<span class="ad__body"><span class="ad__name">' + esc(b.title) + '</span>' +
        '<span class="ad__sub">' + esc(b.sub) + '</span>' +
        '<span class="ad__off">' + esc(b.offer) + '</span></span></a>';
    }).join('');
    var dots = B.map(function (b, i) { return '<i data-dot="' + i + '"' + (i === 0 ? ' class="on"' : '') + '></i>'; }).join('');

    var newest = STORES.slice(0, 14);
    var tickItems = newest.map(function (s) {
      return '<a href="#/s/' + s.id + '">انضم جديد: ' + catName(s.cat) + ' ' + esc(s.name) + ' <b>' + arDate(ADDED) + '</b></a>';
    }).join('');

    var cards = list.map(function (s) {
      var op = isOpen(s);
      return '<a class="store" href="#/s/' + s.id + '">' +
        '<div class="store__ph">' +
          (s.photo ? '<img src="' + esc(s.photo) + '" alt="' + esc(s.name) + '" loading="lazy">' : '<span>' + s.emoji + '</span>') +
          (s.rating ? '<span class="store__rate">★ ' + s.rating + '</span>' : '') +
          '<span class="store__open' + (op ? '' : ' off') + '">' + (op ? 'مفتوح' : 'مقفول') + '</span>' +
        '</div>' +
        '<div class="store__body">' +
          '<div class="store__name">' + esc(s.name) + '</div>' +
          '<div class="store__meta">' + catName(s.cat) +
            ((s.menu && s.menu.length) ? '' : '<span class="pill--menu">المنيو بيتحدث</span>') + '</div>' +
          '<div class="store__addr">' + esc(s.address) + '</div>' +
          '<div class="store__foot"><span class="store__fee">توصيل ' + money(deliveryFee(s)) + '</span>' +
            '<span class="store__go">شوف المحل ‹</span></div>' +
        '</div></a>';
    }).join('');

    app.innerHTML =
      '<section class="hero">' +
        '<span class="hero__eyebrow">⚡ توصيل داخل كفر الزيات</span>' +
        '<h1>اطلب من محلات كفر الزيات<br><b>ووصلك وصلها</b></h1>' +
        '<p>مطاعم، كافيهات، صيدليات وأسواق — الدفع كاش عند الاستلام، وسعر المشوار ظاهر قبل ما تطلب.</p>' +
        '<div class="search">' +
          '<svg class="search__ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
          '<input id="q" type="search" inputmode="search" placeholder="دوّر على محل أو أكلة أو قسم" value="' + esc(q) + '" aria-label="بحث">' +
        '</div>' +
      '</section>' +
      (B.length ? '<section class="ads"><div class="ads__head"><h2>عروض ومحلات مميزة</h2><div class="ads__dots">' + dots + '</div></div>' +
        '<div class="ads__vp" id="adVp"><div class="ads__track" id="adTrack">' + slides + '</div></div></section>' : '') +
      '<section class="tick"><div class="tick__box"><span class="tick__lbl">🆕 كل جديد</span>' +
        '<div class="tick__vp"><div class="tick__row">' + tickItems + tickItems + '</div></div></div></section>' +
      '<div class="cats">' + chips + '</div>' +
      '<div class="wrap"><div class="sec-head"><h2>' + (q ? 'نتايج البحث' : (activeCat === 'all' ? 'المحلات' : catName(activeCat))) + '</h2><small>' + list.length + ' محل</small></div>' +
      (list.length ? '<div class="grid">' + cards + '</div>'
        : '<div class="empty"><div class="empty__ic">🔎</div><h2>مفيش نتايج</h2><p>جرّب اسم تاني أو اختار قسم مختلف.</p></div>') +
      '</div>' + footer();

    var input = $('#q');
    if (input) input.addEventListener('input', function () {
      searchQuery = input.value;
      var pos = input.selectionStart;
      render();
      var el = $('#q'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-cat]'), function (b) {
      b.addEventListener('click', function () { activeCat = b.getAttribute('data-cat'); render(); });
    });
    initAds();
  }

  // منيو صاحب المحل (لو عدّله من لوحته) — بيتحفظ في wasalha/shops/items/{storeId}.__menu
  function loadStoreDoc(storeId, cb) {
    var base = 'https://firestore.googleapis.com/v1/projects/' + FS.project +
      '/databases/(default)/documents/wasalha/';
    fetch(base + 'shops/items/' + encodeURIComponent(storeId) + '?key=' + FS.key)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var f = d && d.fields;
        var m = null;
        try { if (f && f.__menu && f.__menu.stringValue) { m = JSON.parse(f.__menu.stringValue); } } catch (e) { m = null; }
        // المخزون: كل مفتاح تاني في المستند هو اسم صنف وقيمته { qty, available }
        var stock = {};
        if (f) Object.keys(f).forEach(function (k) {
          if (k === "__menu") return;
          var mv = f[k] && f[k].mapValue && f[k].mapValue.fields;
          if (!mv) return;
          stock[k] = {
            qty: mv.qty ? Number(mv.qty.integerValue || mv.qty.doubleValue || 0) : null,
            available: mv.available ? !!(mv.available.booleanValue) : true
          };
        });
        cb(m && m.length ? m : null, stock);
      }).catch(function () { cb(null, null); });
  }

  function soldOut(s, item) {
    var st = s.__stock && s.__stock[item.n];
    if (!st) return false;
    if (st.available === false) return true;
    return typeof st.qty === "number" && st.qty <= 0;
  }

  function viewStore(s) {
    if (!s.__menuTried) {
      s.__menuTried = true;
      loadStoreDoc(s.id, function (m, stock) {
        var changed = false;
        if (m) { s.menu = m; s.menuNote = s.menuNote || 'المحل'; changed = true; }
        if (stock) { s.__stock = stock; changed = true; }
        if (changed) render();
      });
    }
    var inCart = cart.storeId === s.id;
    var body = '';

    if (s.menu) {
      body = '<div class="menu-note">الأسعار من ' + esc(s.menuNote) + '. راجع السعر مع المحل قبل التحضير.</div>' +
        s.menu.map(function (g) {
          return '<section class="group"><h3>' + esc(g.group) + '</h3>' +
            g.items.map(function (item) {
              var line = null;
              cart.lines.forEach(function (l) { if (l.key.indexOf(s.id + '|' + item.n + '|') === 0) line = l; });
              var ctrl;
              var out = soldOut(s, item);
              if (out) {
                ctrl = '<span class="soldout">خلص</span>';
              } else if (item.v) {
                ctrl = item.v.map(function (v) {
                  var key = s.id + '|' + item.n + '|' + v.l;
                  var qty = 0; cart.lines.forEach(function (l) { if (l.key === key) qty = l.qty; });
                  return '<button class="btn btn--ghost" style="padding:7px 10px;font-size:13px" data-add="' + esc(item.n) + '" data-v="' + esc(v.l) + '" data-p="' + (hasPrice(v.p) ? v.p : '') + '">' +
                    esc(v.l) + (hasPrice(v.p) ? ' ' + money(v.p) : '') + (qty ? ' · ' + qty : '') + '</button>';
                }).join(' ');
              } else {
                ctrl = inCart && line
                  ? '<span class="stepper"><button data-qty="' + esc(line.key) + '" data-d="1" aria-label="زيادة">+</button><span>' + line.qty + '</span><button data-qty="' + esc(line.key) + '" data-d="-1" aria-label="تقليل">−</button></span>'
                  : '<button class="add" data-add="' + esc(item.n) + '" data-p="' + (hasPrice(item.p) ? item.p : '') + '" aria-label="أضف">+</button>';
              }
              return '<div class="item' + (out ? " item--out" : "") + '"><div class="item__body"><div class="item__name">' + esc(item.n) + '</div>' +
                (item.d ? '<div class="item__desc">' + esc(item.d) + '</div>' : '') + '</div>' +
                '<div class="item__side">' + (item.v ? '' : priceHtml(item.p)) + ctrl + '</div></div>';
            }).join('') + '</section>';
        }).join('');
    } else {
      body = '<div class="nomenu">' +
        '<h3>المنيو بيتحدث</h3>' +
        '<p>المحل لسه مبعتلناش قائمته بالأسعار، فمش بنكتب أسعار من عندنا. اكتب طلبك تحت، والمحل يرد عليك بالسعر والتوفر قبل التحضير.</p>' +
        '<label class="field"><span>اكتب طلبك</span>' +
        '<textarea id="custom" placeholder="مثال: ٢ كيلو طماطم، رغيف عيش، علبة لبن"></textarea></label>' +
        '<button class="btn btn--primary btn--block" id="addcustom">أضف الطلب للسلة</button>' +
        '<p class="note">السعر يتحدد من المحل ويتأكد معاك قبل التحضير.</p>' +
      '</div>';
    }

    var actionBtns = '';
    if (s.whatsapp) actionBtns += '<a class="btn btn--wa" href="' + waLink(s.whatsapp, 'السلام عليكم، عايز أطلب من ' + s.name) + '" target="_blank" rel="noopener">واتساب المحل</a>';
    actionBtns += '<a class="btn btn--ghost" href="tel:' + s.phones[0] + '">اتصال</a>';
    if (s.maps) actionBtns += '<a class="btn btn--ghost" href="' + s.maps + '" target="_blank" rel="noopener">الموقع</a>';

    app.innerHTML =
      '<a class="back" href="#/">→ كل المحلات</a>' +
      '<div class="cover">' + (s.photo ? '<img src="' + esc(s.photo) + '" alt="' + esc(s.name) + '" style="width:92px;height:92px;object-fit:cover;border-radius:16px;flex:0 0 auto;display:block">' : '<div class="tile tile--' + s.tint + '">' + s.emoji + '</div>') +
        '<div><h1>' + esc(s.name) + '</h1><p>' + esc(s.desc) + '</p></div></div>' +
      '<div class="info">' +
        '<div class="info__row"><span class="info__ic">📍</span><div>' + esc(s.address) + '</div></div>' +
        '<div class="info__row"><span class="info__ic">🕒</span><div>' + esc(s.hoursText) + ' ' + statusPill(s) + '</div></div>' +
        '<div class="info__row"><span class="info__ic">📞</span><div>' + s.phones.map(function (p) {
            return '<a href="tel:' + p + '" dir="ltr" style="display:inline-block">' + p + '</a>';
          }).join(' · ') + '</div></div>' +
        (s.rating ? '<div class="info__row"><span class="info__ic">⭐</span><div>تقييم جوجل ' + s.rating.toFixed(1) + ' من ' + s.ratingCount + ' تقييم</div></div>' : '') +
        '<div class="info__row"><span class="info__ic">💵</span><div>الدفع كاش عند الاستلام · التوصيل ' + money(deliveryFee(store(cart.storeId)||{})) + '</div></div>' +
      '</div>' +
      '<div class="actions">' + actionBtns + '</div>' +
      mapBlock(s) +
      body + footer();
    initStoreMap(s);

    Array.prototype.forEach.call(app.querySelectorAll('[data-add]'), function (b) {
      b.addEventListener('click', function () {
        var name = b.getAttribute('data-add'), v = b.getAttribute('data-v'), pRaw = b.getAttribute('data-p');
        var p = (pRaw === null || pRaw === '' || pRaw === 'null' || isNaN(Number(pRaw))) ? null : Number(pRaw);
        var item = { n: name, p: p };
        if (v) { var grp = null; s.menu.forEach(function (g) { g.items.forEach(function (i) { if (i.n === name) grp = i; }); }); addLine(s, grp || item, { l: v, p: p }); }
        else addLine(s, item, null);
      });
    });
    bindGps();
    Array.prototype.forEach.call(app.querySelectorAll('[data-qty]'), function (b) {
      b.addEventListener('click', function () { setQty(b.getAttribute('data-qty'), +b.getAttribute('data-d')); });
    });
    bindGps();
    var ac = $('#addcustom');
    if (ac) ac.addEventListener('click', function () {
      var t = $('#custom').value.trim();
      if (t.length < 3) { toast('اكتب طلبك الأول'); return; }
      addCustom(s, t, null);
    });
  }

  /* ---------- خريطة مدمجة (Leaflet + OpenStreetMap، من غير أي مفتاح) ---------- */
  /* ---------- تعديلات الأدمن (منيو/أسعار/إيقاف) من Firestore فوق الكتالوج المدمج ---------- */
  function applyCatalogOverrides() {
    var list = window.WASALHA_STORES || [];
    if (!list.length) return Promise.resolve(false);
    var url = 'https://firestore.googleapis.com/v1/projects/' + FS.project +
      '/databases/(default)/documents/wasalha/catalog/stores?key=' + FS.key + '&pageSize=300';
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.documents) return false;
      var map = {};
      d.documents.forEach(function (doc) {
        var id = doc.name.split('/').pop(), f = doc.fields || {}, o = {};
        if (f.hidden && f.hidden.booleanValue) o.hidden = true;
        if (f.name && f.name.stringValue) o.name = f.name.stringValue;
        if (f.phonesJson && f.phonesJson.stringValue) { try { o.phones = JSON.parse(f.phonesJson.stringValue); } catch (e) {} }
        if (f.menuJson && f.menuJson.stringValue) { try { o.menu = JSON.parse(f.menuJson.stringValue); } catch (e) {} }
        if (f.priceNote && f.priceNote.stringValue) o.menuNote = f.priceNote.stringValue;
        if (f.address && f.address.stringValue) o.address = f.address.stringValue;
        if (f.photo && f.photo.stringValue) o.photo = f.photo.stringValue;
        if (f.cat && f.cat.stringValue) o.cat = f.cat.stringValue;
        if (f.hoursText && f.hoursText.stringValue) o.hoursText = f.hoursText.stringValue;
        map[id] = o;
      });
      list.forEach(function (s) { var o = map[s.id]; if (o) { for (var k in o) s[k] = o[k]; } });
      window.WASALHA_STORES = list.filter(function (s) { return !s.hidden; });
      return true;
    }).catch(function () { return false; });
  }

  function coordsOf(s) {
    if (s.lat && s.lng) return [Number(s.lat), Number(s.lng)];
    var m = String(s.maps || '').match(/query=(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (m) return [Number(m[1]), Number(m[2])];
    return null;
  }
  function mapBlock(s) {
    return coordsOf(s) ? '<div id="storeMap" style="height:210px;border-radius:16px;overflow:hidden;margin:12px 0;border:1px solid #EFE6D8;background:#F4EFE6"></div>' : '';
  }
  function initStoreMap(s) {
    var el = document.getElementById('storeMap');
    var c = coordsOf(s);
    if (!el || !c || typeof L === 'undefined') return;
    try {
      var map = L.map(el, { scrollWheelZoom: false }).setView(c, 16);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© OpenStreetMap'
      }).addTo(map);
      L.marker(c).addTo(map).bindPopup(esc(s.name));
      setTimeout(function () { map.invalidateSize(); }, 300);
    } catch (e) {}
  }

  /* ---------- «استخدم موقعي الحالي»: إذن + إحداثيات + عنوان من الخريطة ---------- */
  function bindGps() {
    var gps = document.getElementById('useGps');
    if (!gps || gps.__bound) return;
    gps.__bound = true;
    gps.addEventListener('click', function () {
      var m = document.getElementById('gpsMsg');
      var setMsg = function (t) { if (m) m.textContent = t; };
      if (!navigator.geolocation) { setMsg('متصفحك مش بيدعم تحديد الموقع — اكتب العنوان بنفسك'); return; }
      setMsg('بنحدد موقعك…');
      gps.disabled = true;
      navigator.geolocation.getCurrentPosition(function (pos) {
        var lat = pos.coords.latitude, lng = pos.coords.longitude;
        window.__custPos = { lat: lat, lng: lng };
        setMsg('لقينا موقعك… بنكتب العنوان');
        var done = function (txt) {
          var a = document.getElementById('f-addr');
          if (a && txt && a.value.trim().length < 4) a.value = txt;
          setMsg(txt ? 'تم — راجع العنوان وعدّله لو محتاج' : 'حددنا موقعك — كمّل تفاصيل العنوان بنفسك');
          gps.disabled = false;
        };
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 9000);
        fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=ar&lat=' + lat + '&lon=' + lng, {
          headers: { 'Accept': 'application/json' }, signal: ctrl ? ctrl.signal : undefined
        }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            clearTimeout(t);
            var txt = d && d.display_name ? d.display_name.split(',').map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 4).join('، ') : '';
            done(txt);
          })
          .catch(function () { clearTimeout(t); done(''); });
      }, function (e) {
        gps.disabled = false;
        var code = e && e.code;
        if (code === 1) setMsg('لازم تسمح بالموقع من إعدادات المتصفح، أو اكتب العنوان بنفسك');
        else if (code === 3) setMsg('خد وقت طويل في تحديد الموقع — جرّب تاني أو اكتب العنوان');
        else setMsg('مش قادرين نحدد موقعك — اكتب العنوان بنفسك');
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    });
  }

  function viewCart() {
    if (!cart.lines.length) {
      app.innerHTML = '<div class="empty"><div class="empty__ic">🧺</div><h2>السلة فاضية</h2><p>اختار محل وأضف طلبك.</p>' +
        '<p style="margin-top:14px"><a class="btn btn--primary" href="#/">تصفح المحلات</a></p></div>';
      return;
    }
    var s = store(cart.storeId);
    var hasCustom = cart.lines.some(function (l) { return l.custom || !hasPrice(l.price); });
    var lines = cart.lines.map(function (l) {
      return '<div class="line"><div class="line__b"><div class="line__n">' + esc(l.name) + '</div>' +
        (l.variant ? '<div class="line__v">' + esc(l.variant) + '</div>' : '') +
        (hasPrice(l.price) ? '' : '<div class="line__v">السعر يتأكد من المحل</div>') + '</div>' +
        '<span class="stepper"><button data-qty="' + esc(l.key) + '" data-d="1">+</button><span>' + l.qty + '</span><button data-qty="' + esc(l.key) + '" data-d="-1">−</button></span>' +
        '<div class="line__p">' + (hasPrice(l.price) ? money(l.price * l.qty) : '—') + '</div></div>';
    }).join('');

    app.innerHTML =
      '<a class="back" href="#/s/' + s.id + '">→ ' + esc(s.name) + '</a>' +
      '<div class="pad"><h1 style="font-size:20px;margin:6px 0 12px">سلة الطلب</h1></div>' +
      '<div class="pad"><div class="card">' + lines +
        '<div class="sum"><span>الأصناف</span><span>' + money(cartTotal()) + '</span></div>' +
        '<div class="sum"><span>التوصيل</span><span>' + money(deliveryFee(s)) + '</span></div>' +
        '<div class="sum" style="font-size:17px"><span>الإجمالي</span><span>' + money(cartTotal() + deliveryFee(s)) + '</span></div>' +
        (hasCustom ? '<p class="note">في أصناف سعرها يتأكد من المحل، مش محسوبة في الإجمالي.</p>' : '') +
        '<p class="note">سعر المشوار من ملف الإعداد · الدفع كاش عند الاستلام</p>' +
      '</div></div>' +
      '<div class="pad" style="margin-top:16px"><div class="card">' +
        '<h2 style="font-size:16px;margin:0 0 12px">بيانات التوصيل</h2>' +
        '<label class="field"><span>الاسم</span><input id="f-name" autocomplete="name" placeholder="اسمك"><div class="err">اكتب اسمك</div></label>' +
        '<label class="field"><span>رقم الموبايل</span><input id="f-phone" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx" autocomplete="tel"><div class="err">رقم مصري من 11 رقم يبدأ بـ 01</div></label>' +
        '<label class="field"><span>العنوان</span><textarea id="f-addr" placeholder="الشارع، علامة مميزة، الدور"></textarea><div class="err">اكتب عنوان واضح</div></label>' +
        '<div style="margin:-6px 0 10px"><button type="button" class="btn btn--ghost" id="useGps" style="font-size:13px;padding:8px 12px">📍 استخدم موقعي الحالي</button><span id="gpsMsg" class="muted" style="font-size:12px;margin-inline-start:8px"></span></div>' +
        '<label class="field"><span>ملاحظات (اختياري)</span><textarea id="f-notes" placeholder="مثال: بدون بصل، اتصل قبل الوصول"></textarea></label>' +
        '<div class="field"><span>طريقة الدفع</span><div class="card" style="padding:12px;box-shadow:none;background:#F7FBF9;border-color:#DDEBE5">' +
          '<b>كاش عند الاستلام</b><div class="hint" style="color:var(--muted);font-size:12px">هي الطريقة الوحيدة المتاحة في النسخة الأولى.</div></div></div>' +
        '<button class="btn btn--primary btn--block" id="send">إتمام الطلب</button>' +
        '<p class="note">مش لازم حساب — تقدر تطلب كزائر. بالضغط على إتمام الطلب، الطلب بيتسجل وبيتبعت للمحل على واتساب أو يتصل بيه.</p>' +
      '</div></div>' + footer();

    bindGps();
    Array.prototype.forEach.call(app.querySelectorAll('[data-qty]'), function (b) {
      b.addEventListener('click', function () { setQty(b.getAttribute('data-qty'), +b.getAttribute('data-d')); });
    });
    $('#send').addEventListener('click', submitOrder);
    prefillCustomer();
  }

  // تعبئة بيانات العميل المحفوظة عشان الطلب الجاي يبقى بضغطة
  function prefillCustomer() {
    if (!window.WASALHA || !window.WASALHA.auth) return;
    window.WASALHA.loadFirebase(function (ok) {
      var a = ok && window.WASALHA.auth();
      if (!a) return;
      a.onAuthStateChanged(function (u) {
        if (!u) return;
        window.__custUser = u;
        var db = window.firebase.firestore();
        db.collection('wasalha').doc('users').collection('list').doc(u.uid).get().then(function (d) {
          if (!d.exists) return;
          var p = d.data();
          var n = document.getElementById('f-name'), ph = document.getElementById('f-phone'), ad = document.getElementById('f-addr');
          if (n && !n.value && p.name) n.value = p.name;
          if (ph && !ph.value && p.phone) ph.value = p.phone;
          if (ad && !ad.value && p.addresses && p.addresses.length) {
            var def = p.addresses.filter(function (x) { return x.default; })[0] || p.addresses[0];
            if (def) ad.value = def.text;
          }
        }).catch(function () {});
      });
    });
  }

  function fieldBad(id, bad) { $(id).parentNode.classList.toggle('is-bad', bad); return !bad; }
  function submitOrder() {
    // الطلب مش لازم حساب: بنشوف بسرعة لو فيه حساب مسجل، ولو مفيش بنكمّل كزائر
    if (!window.__custUser && !window.__guestOk) {
      var btn0 = $('#send'); if (btn0) { btn0.disabled = true; btn0.textContent = 'ثانية واحدة...'; }
      var fired = false;
      var fire = function (u) {
        if (fired) return;
        fired = true;
        window.__custUser = u || null;
        window.__guestOk = !u;
        var b = $('#send'); if (b) { b.disabled = false; b.textContent = 'إتمام الطلب'; }
        submitOrder();
      };
      // مهلة صارمة: مفيش «جارٍ التحقق» للأبد
      setTimeout(function () { fire(null); }, 4000);
      if (!window.WASALHA) { fire(null); return; }
      try {
        window.WASALHA.loadFirebase(function (ok) {
          var a = ok && window.WASALHA.auth();
          if (!a) { fire(null); return; }
          var unsub = a.onAuthStateChanged(function (u) {
            if (typeof unsub === 'function') { try { unsub(); } catch (e) {} }
            fire(u || null);
          });
        });
      } catch (e) { fire(null); }
      return;
    }
    var name = $('#f-name').value.trim();
    var phone = $('#f-phone').value.trim().replace(/\s|-/g, '');
    var addr = $('#f-addr').value.trim();
    var notes = $('#f-notes').value.trim();
    var ok = true;
    ok = fieldBad('#f-name', name.length < 3) && ok;
    ok = fieldBad('#f-phone', !/^01[0-9]{9}$/.test(phone)) && ok;
    ok = fieldBad('#f-addr', addr.length < 8) && ok;
    if (!ok) { toast('راجع البيانات الناقصة'); return; }

    var s = store(cart.storeId);
    var fee = deliveryFee(s);
    var no = 'WS-' + Date.now().toString(36).toUpperCase().slice(-5);
    var linesTxt = cart.lines.map(function (l) {
      return l.qty + ' × ' + l.name + (l.variant ? ' (' + l.variant + ')' : '') + ' — ' + (hasPrice(l.price) ? money(l.price * l.qty) : 'السعر يتأكد');
    }).join('\n');
    var text = 'طلب جديد من «وصلها»\nرقم الطلب: ' + no +
      '\nالمحل: ' + s.name +
      '\n--------------------\n' + linesTxt +
      '\n--------------------\nالأصناف: ' + money(cartTotal()) + '\nالتوصيل: ' + money(fee) + '\nالإجمالي: ' + money(cartTotal() + fee) +
      '\nالدفع: كاش عند الاستلام' +
      '\nالاسم: ' + name + '\nالموبايل: ' + phone + '\nالعنوان: ' + addr +
      (notes ? '\nملاحظات: ' + notes : '');

    var items = cart.lines.map(function (l) {
      return { name: l.name + (l.variant ? ' (' + l.variant + ')' : ''), price: l.price || 0, qty: l.qty };
    });
    var order = {
      id: no, no: no, storeId: s.id, shopId: s.id, storeName: s.name,
      customerUid: (window.__custUser && window.__custUser.uid) || '',
      items: items, subtotal: cartTotal(), delivery: fee, total: cartTotal() + fee,
      customer: { name: name, phone: phone, address: addr, notes: notes },
      status: 'new', createdAt: new Date().toISOString(),
      text: text, name: name, phone: phone, address: addr, notes: notes, at: new Date().toISOString()
    };
    var hist = load('orders', []);
    hist.unshift(order); save('orders', hist.slice(0, 40));
    save('last', order); window.__lastOrder = order;

    var btn = $('#send'); btn.disabled = true; btn.textContent = 'بيتسجل...';
    fetchOwnerUid(s.id).then(function (uid) {
      order.shopUid = uid || '';
      // في ntfy بنبعت تنبيه خفيف بس (من غير اسم/تليفون/عنوان العميل — القناة عامة)
      // نص الإشعار: رقم الطلب والإجمالي بس — مفيش اسم/تليفون/عنوان على القناة العامة
      var pingText = 'طلب جديد ' + no + '\n' + s.name + ' · ' + money(order.total) + '\nالدفع كاش عند الاستلام';
      // قناة كل محل لوحدها: اسم مشتق من uid المالك
      var topic = order.shopUid ? orderTopic(order.shopUid) : CONFIG.logs.orders;
      return Promise.all([
        firestoreWrite(order),
        createTrack(order),
        postLog(topic, pingText, 'طلب جديد ' + no),
        notifyNewOrder(order)
      ]);
    }).then(function () {
      // تنبيه صاحب المحل في الخلفية (رقم الطلب + الإجمالي بس)
      try { if (window.WPush) window.WPush.order({ orderId: no, storeId: s.id, total: order.total, storeName: s.name }); } catch (e) {}
      cart = { storeId: null, lines: [] }; saveCart();
      location.hash = '#/done/' + no;
    });
  }


  /* ---------- كتابة الطلب في Firestore تحت /wasalha/orders ---------- */
  var FS = { key: 'AIzaSyAKYn7QyEk2L6fkuzIzVQvU_44nLwH4c6g', project: 'wasalha-app-eg' };
  function fsVal(v) {
    if (typeof v === 'number') return { doubleValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(fsVal) } };
    if (v && typeof v === 'object') {
      var f = {}; Object.keys(v).forEach(function (k) { f[k] = fsVal(v[k]); }); return { mapValue: { fields: f } };
    }
    return { stringValue: String(v == null ? '' : v) };
  }
  // صاحب المحل (uid) بيتقرا من مستند الكتالوج عشان الطلب يوصل للوحة صح
  function fetchOwnerUid(storeId) {
    // wasalha/storeOwners/{storeId} = { uid } — بيتكتب أوتوماتيك لما صاحب المحل يفتح لوحته
    var base = 'https://firestore.googleapis.com/v1/projects/' + FS.project +
      '/databases/(default)/documents/wasalha/';
    return fetch(base + 'storeOwners/list/' + encodeURIComponent(storeId) + '?key=' + FS.key)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var f = d && d.fields && d.fields.uid;
        if (f && f.stringValue) return f.stringValue;
        // احتياطي: مستند الكتالوج
        return fetch(base + 'catalog/stores/' + encodeURIComponent(storeId) + '?key=' + FS.key)
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (c) {
            var o = c && c.fields && c.fields.ownerUid;
            return o && o.stringValue ? o.stringValue : '';
          }).catch(function () { return ''; });
      }).catch(function () { return ''; });
  }

  function firestoreWrite(order) {
    var fields = {};
    Object.keys(order).forEach(function (k) { fields[k] = fsVal(order[k]); });
    var url = 'https://firestore.googleapis.com/v1/projects/' + FS.project +
      '/databases/(default)/documents/wasalha/orders/list?documentId=' + encodeURIComponent(order.id) +
      '&key=' + FS.key;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fields }) })
      .then(function (r) { return r.ok; }).catch(function () { return false; });
  }

  // مستند التتبع العام للعميل (بدون بيانات شخصية) — wasalha/track/list/{no}
  function createTrack(o) {
    var at = new Date().toISOString();
    var fields = {
      id: fsVal(o.id), storeId: fsVal(o.storeId), storeName: fsVal(o.storeName),
      status: fsVal('new'), statusAt: fsVal(at), updatedAt: fsVal(at),
      total: fsVal(Number(o.total) || 0),
      custName: fsVal(String((o.customer && o.customer.name) || '').split(' ')[0]),
      custLat: fsVal(Number((window.__custPos || {}).lat) || 0),
      custLng: fsVal(Number((window.__custPos || {}).lng) || 0)
    };
    var url = 'https://firestore.googleapis.com/v1/projects/' + FS.project +
      '/databases/(default)/documents/wasalha/track/list?documentId=' + encodeURIComponent(o.id) + '&key=' + FS.key;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fields }) })
      .then(function (r) { return r.ok; }).catch(function () { return false; });
  }

  /* ---------- إشعارات داخل الموقع (wasalha/notifications/list) ---------- */
  function notifyDoc(n) {
    n.createdAt = new Date().toISOString();
    var fields = {};
    Object.keys(n).forEach(function (k) { fields[k] = fsVal(n[k]); });
    var url = 'https://firestore.googleapis.com/v1/projects/' + FS.project +
      '/databases/(default)/documents/wasalha/notifications/' + encodeURIComponent(n.audience) + '?key=' + FS.key;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fields }) })
      .then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function notifyNewOrder(o) {
    var admin = ((CONFIG.admin || {}).uid) || '';
    var body = o.storeName + ' · ' + money(o.total) + ' · ' + ((o.customer && o.customer.name) || 'عميل');
    var jobs = [];
    if (o.shopUid) {
      jobs.push(notifyDoc({ audience: 'm_' + o.shopUid, title: 'طلب جديد ' + o.no, body: body, kind: 'order', orderId: o.id, orderNo: o.no, storeName: o.storeName }));
    }
    if (admin) {
      jobs.push(notifyDoc({ audience: 'admin', title: 'طلب جديد ' + o.no, body: body, kind: 'order', orderId: o.id, orderNo: o.no, storeName: o.storeName }));
    }
    return Promise.all(jobs);
  }

  // سعر المشوار: من ملف الإعداد (سعر المحل أو المنطقة أو الافتراضي)
  function deliveryFee(s) {
    var d = CONFIG.delivery || {};
    if (d.per_store && d.per_store[s.id] != null) return Number(d.per_store[s.id]);
    return Number(d.default_fee || 0);
  }

  // اسم قناة إشعارات المحل — نفس الاسم بيتحسب في لوحة المحل من نفس الـuid
  function orderTopic(uid) { return 'wasalha-kz-o-' + String(uid || '').toLowerCase(); }

  // ناشر ntfy بـJSON: العنوان العربي بيتبعت صح (الهيدرز مش بتدعم UTF-8 بشكل موثوق)
  function postLog(topic, body, title) {
    var url = CONFIG.logs.base;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 7000);
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: topic, title: title || 'وصلها', message: body, tags: ['bell'], priority: 4 }),
      signal: ctrl ? ctrl.signal : undefined
    }).catch(function () { return null; }).then(function (r) { clearTimeout(t); return r; });
  }

  function viewDone(no) {
    var o = window.__lastOrder || load('last', null);
    if (!o || (o.id || o.no) !== no) { location.hash = '#/'; return; }
    window.__lastOrder = o;
    var s = store(o.storeId);
    var wa = s && s.whatsapp ? '<a class="btn btn--wa btn--block" href="' + waLink(s.whatsapp, o.text) + '" target="_blank" rel="noopener">ابعت الطلب للمحل على واتساب</a>' : '';
    var call = s ? '<a class="btn btn--ghost btn--block" href="tel:' + s.phones[0] + '">اتصل بالمحل واقرأ الطلب</a>' : '';
    app.innerHTML =
      '<div class="done"><div class="done__ic">✓</div><h1>طلبك جاهز</h1>' +
        '<p>اتسجل عندنا برقم</p><div class="ono" dir="ltr">' + esc(o.id || o.no) + '</div>' +
        '<div class="card" style="margin:14px 0 0;text-align:right">' +
          '<div class="sum"><span>الأصناف</span><span>' + money(o.subtotal != null ? o.subtotal : o.total) + '</span></div>' +
          '<div class="sum"><span>التوصيل</span><span>' + money(o.delivery || 0) + '</span></div>' +
          '<div class="sum" style="font-size:17px"><span>الإجمالي</span><span>' + money(o.total) + '</span></div>' +
        '</div>' +
        '<p style="margin-top:14px">دلوقتي ابعت نفس الطلب للمحل عشان يبدأ يحضّره.</p></div>' +
      '<div class="pad"><div class="card recap">' +
        '<div style="font-weight:800;margin-bottom:8px">' + esc(o.storeName) + '</div>' +
        '<pre style="white-space:pre-wrap;font-family:inherit;font-size:13.5px;color:var(--ink-2);margin:0">' + esc(o.text) + '</pre>' +
      '</div></div>' +
      '<div class="pad" style="margin-top:12px;display:grid;gap:8px">' + wa + call +
        '<a class="btn btn--block" style="background:#C2410C;color:#fff" href="track.html?code=' + encodeURIComponent(o.id || o.no) + '">تابع طلبك لحظة بلحظة</a>' +
        '<button class="btn btn--ghost btn--block" id="copy">انسخ الطلب</button>' +
        '<a class="btn btn--ghost btn--block" href="#/">رجوع للمحلات</a></div>' + footer();
    $('#copy').addEventListener('click', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(o.text).then(function () { toast('اتنسخ'); });
      else toast('انسخ النص من فوق');
    });
  }

  function viewOrders() {
    var hist = load('orders', []);
    var rows = hist.length ? hist.map(function (o) {
      return '<div class="line"><div class="line__b"><div class="line__n">' + esc(o.storeName) + '</div>' +
        '<div class="line__v" dir="ltr">' + esc(o.no) + ' · ' + new Date(o.at).toLocaleString('ar-EG') + '</div>' +
        '<a href="track.html?code=' + encodeURIComponent(o.no) + '" style="font-size:12.5px;color:#C2410C;font-weight:700;text-decoration:none">تتبع الطلب ←</a></div>' +
        '<div class="line__p">' + money(o.total) + '</div></div>';
    }).join('') : '<p class="note">مفيش طلبات على الجهاز ده.</p>';
    app.innerHTML = '<a class="back" href="#/">→ الرئيسية</a><div class="pad"><h1 style="font-size:20px;margin:6px 0 12px">طلباتي</h1>' +
      '<div class="card">' + rows + '</div></div>' + footer();
  }

  function viewJoin() {
    var opts = CATEGORIES.filter(function (c) { return c.id !== 'all'; }).map(function (c) {
      return '<option value="' + c.id + '">' + c.name + '</option>';
    }).join('');
    app.innerHTML = '<a class="back" href="#/">→ الرئيسية</a>' +
      '<div class="pad"><div class="card">' +
        '<h1 style="font-size:20px;margin:0 0 6px">سجّل محلك في «وصلها»</h1>' +
        '<p style="margin:0 0 16px;color:var(--muted);font-size:13.5px">ابعت بيانات محلك وهنراجعها ونكلمك. التسجيل مجاني في المرحلة الأولى.</p>' +
        '<label class="field"><span>اسم المحل</span><input id="j-name" placeholder="اسم المحل زي اللافتة"><div class="err">اكتب اسم المحل</div></label>' +
        '<label class="field"><span>النوع</span><select id="j-cat">' + opts + '</select></label>' +
        '<label class="field"><span>العنوان</span><textarea id="j-addr" placeholder="الشارع وعلامة مميزة"></textarea><div class="err">اكتب العنوان</div></label>' +
        '<label class="field"><span>رقم التليفون / واتساب</span><input id="j-phone" dir="ltr" inputmode="tel" placeholder="01xxxxxxxxx"><div class="err">رقم صحيح من 11 رقم يبدأ بـ 01</div></label>' +
        '<label class="field"><span>مواعيد العمل</span><input id="j-hours" placeholder="مثال: يوميًا 10 ص – 2 ص"></label>' +
        '<label class="field"><span>اسم المسؤول (اختياري)</span><input id="j-owner"></label>' +
        '<button class="btn btn--primary btn--block" id="jsend">ابعت الطلب</button>' +
        '<p class="note">هنكلمك على نفس الرقم عشان نأكد البيانات والمنيو.</p>' +
      '</div></div>' + footer();

    $('#jsend').addEventListener('click', function () {
      var name = $('#j-name').value.trim(), addr = $('#j-addr').value.trim();
      var phone = $('#j-phone').value.trim().replace(/\s|-/g, '');
      var cat = $('#j-cat').value, hours = $('#j-hours').value.trim(), owner = $('#j-owner').value.trim();
      var ok = true;
      ok = fieldBad('#j-name', name.length < 2) && ok;
      ok = fieldBad('#j-addr', addr.length < 5) && ok;
      ok = fieldBad('#j-phone', !/^01[0-9]{9}$/.test(phone)) && ok;
      if (!ok) { toast('راجع البيانات الناقصة'); return; }
      var text = 'طلب تسجيل محل\nالاسم: ' + name + '\nالنوع: ' + catName(cat) + '\nالعنوان: ' + addr +
        '\nالتليفون: ' + phone + '\nالمواعيد: ' + (hours || 'غير مذكورة') + (owner ? '\nالمسؤول: ' + owner : '') +
        '\nالتاريخ: ' + new Date().toLocaleString('ar-EG');
      var btn = $('#jsend'); btn.disabled = true; btn.textContent = 'بيبعت...';
      notifyDoc({ audience: 'admin', title: 'طلب تسجيل محل جديد', body: name + ' · ' + catName(cat) + ' · ' + phone, kind: 'signup' });
      // على القناة العامة بنبعت اسم المحل ونوعه بس — التليفون والعنوان بيتسجلوا في إشعار الأدمن جوه الموقع
      postLog(CONFIG.logs.signups, 'محل جديد: ' + name + ' (' + catName(cat) + ')', 'Store signup').then(function () {
        app.innerHTML = '<div class="done"><div class="done__ic">✓</div><h1>وصلنا طلبك</h1>' +
          '<p>هنراجع بيانات محلك ونكلمك على ' + esc(phone) + ' في أقرب وقت.</p>' +
          '<p style="margin-top:18px"><a class="btn btn--primary" href="#/">رجوع للمحلات</a></p></div>' + footer();
      });
    });
  }

  function appBlock() {
    var a = CONFIG.app || {};
    var live = !!a.url;
    var btn = live
      ? '<a class="btn btn--primary btn--block" href="' + esc(a.url) + '"' + (a.store ? ' target="_blank" rel="noopener"' : ' download') + '>' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/></svg>' +
        esc(a.label || 'حمّل التطبيق') + '</a>'
      : '<a class="btn btn--primary btn--block" href="index.html">' + esc(a.soon || 'افتح وصلها من المتصفح') + '</a>';
    return '<div class="appdl">' +
      '<div class="appdl__t"><b>' + esc(a.label || 'حمّل التطبيق') + '</b>' +
      '<span>' + esc(a.note || '') + '</span></div>' + btn + '</div>';
  }

  function footer() {
    return appBlock() +
      '<div class="foot2"><div class="foot2__in">' +
        '<div><div class="foot2__brand"><img src="assets/brand/bike.png" alt=""><b>وصلها</b></div>' +
          '<p>توصيل طلبات كفر الزيات: مطاعم، كافيهات، صيدليات وأسواق. الدفع كاش عند الاستلام، وسعر المشوار ظاهر في السلة والفاتورة.</p>' +
          '<p style="margin-top:8px">الأسعار والأرقام من بيانات المحلات المعلنة، وتتأكد مع المحل قبل التحضير.</p></div>' +
        '<div><h3>أقسام</h3>' +
          '<a href="#/c/restaurants">المطاعم</a><a href="#/c/cafes">الكافيهات</a>' +
          '<a href="#/c/pharmacies">الصيدليات</a><a href="#/c/markets">الأسواق</a>' +
          '<a href="#/c/retail">المحلات</a></div>' +
        '<div><h3>وصلها</h3>' +
          '<a href="about.html">من نحن</a><a href="contact.html">اتصل بنا</a>' +
          '<a href="pricing.html">قائمة الأسعار</a><a href="download.html">تحميل التطبيق</a>' +
          '<a href="track.html">تتبع طلبك</a>' +
          '<a href="account.html">حسابي</a><a href="merchant.html">سجّل محلك</a></div>' +
      '</div><div class="foot2__bar">© وصلها — طلبات كفر الزيات · الدفع كاش عند الاستلام</div></div>';
  }

  function renderCartBar() {
    if (!cartBarHost) return;
    var n = cartCount();
    document.body.classList.toggle('has-cart', n > 0);
    if (!n) { cartBarHost.innerHTML = ''; return; }
    var s = store(cart.storeId);
    cartBarHost.innerHTML = '<div class="cartbar" role="button" tabindex="0" id="cartbarBtn">' +
      '<div class="cartbar__l"><span class="cartbar__n">' + esc(s ? s.name : '') + '</span>' +
      '<span class="cartbar__t">' + n + ' صنف · ' + (cartTotal() > 0 ? money(cartTotal()) : 'السعر عند المحل') + '</span></div>' +
      '<div class="cartbar__go">إتمام الطلب ‹</div></div>';
    var b = $('#cartbarBtn');
    b.addEventListener('click', function () { location.hash = '#/cart'; });
  }

  function render() {
    var h = location.hash || '#/';
    var m;
    if (h.indexOf('#/s/') === 0) {
      var s = store(h.slice(4));
      if (s) viewStore(s); else { app.innerHTML = '<div class="empty"><h2>المحل مش موجود</h2><p><a class="linkish" href="#/">رجوع</a></p></div>'; }
    } else if (h.indexOf('#/c/') === 0) {
      activeCat = h.slice(4) || 'all';
      viewHome();
    } else if (h === '#/cart') viewCart();
    else if ((m = h.match(/^#\/done\/(.+)$/))) viewDone(m[1]);
    else if (h === '#/orders') viewOrders();
    else if (h === '#/join') viewJoin();
    else viewHome();
    renderCartBar();
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', render);
  render();
  // تعديلات الأدمن (منيو/أسعار/إيقاف) بتتجاب بعد أول رسم وبتعيد الرسم
  applyCatalogOverrides().then(function (changed) { if (changed) render(); });
})();


/* ---------- PULL-TO-REFRESH (works in browser + inside the app) ----------
   اسحب لأسفل من أول الصفحة عشان تجيب أحدث المحلات والأسعار. */
(function pullToRefresh(){
  if (window.__ptr) return; window.__ptr = true;
  var startY = 0, pulling = false, bar = null;
  function indicator(){
    if (bar) return bar;
    bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:0;background:#C2410C;color:#fff;' +
      'font:700 13px/38px system-ui,sans-serif;text-align:center;overflow:hidden;z-index:9999;transition:height .18s';
    bar.textContent = 'اسحب للتحديث';
    document.body.appendChild(bar);
    return bar;
  }
  document.addEventListener('touchstart', function(e){
    if (window.scrollY <= 0 && !document.querySelector('.sheet, .modal, .drawer')) {
      startY = e.touches[0].clientY; pulling = true;
    }
  }, {passive:true});
  document.addEventListener('touchmove', function(e){
    if (!pulling) return;
    var d = e.touches[0].clientY - startY;
    if (d > 12) { var b = indicator(); b.style.height = Math.min(d, 64) + 'px'; b.textContent = d > 64 ? 'سيب عشان يتحدث' : 'اسحب للتحديث'; }
  }, {passive:true});
  document.addEventListener('touchend', function(e){
    if (!pulling) return; pulling = false;
    var d = (e.changedTouches[0] ? e.changedTouches[0].clientY : 0) - startY;
    if (bar) { bar.style.height = '0px'; }
    if (d > 64) {
      var u = new URL(location.href);
      u.searchParams.set('t', Date.now());
      location.replace(u.toString());
    }
  }, {passive:true});
})();
