/* =========================================================================
   ساقية الصاوي — تذاكر على واتساب (demo)
   Single-page demo: buyer chat, seat map, simulated payment, QR ticket,
   organizer gate console with scan-twice validation.
   ========================================================================= */
(function () {
  'use strict';

  /* ------------------------------ data --------------------------------- */
  var EVENT = {
    id: 'khaled-elfayed-2027-01-17',
    org: 'ساقية الصاوي',
    orgEn: 'El Sawy Culturewheel',
    title: 'خالد الفايد',
    dateLong: 'الأحد 17 يناير 2027',
    time: '7:00 م',
    doors: 'الأبواب 6:30 م',
    venue: 'قاعة النهر — ساقية الصاوي',
    area: 'آخر شارع 26 يوليو، الزمالك، القاهرة',
    price: 300,
    currency: 'ج.م'
  };

  var ROWS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  var PER_ROW = 25;   // 26 x 25 = 650 = سعة قاعة النهر

  var SEED_SOLD = ['A2', 'A5', 'B3', 'B7', 'C1', 'C6', 'D4', 'E9'];

  var SEED_ORDERS = [
    { ref: 'SAK-2F41', name: 'أحمد محمود', phone: '01001234567', seat: 'A2', paidAt: '2027-01-16T19:12:00', enteredAt: '2027-01-17T18:41:00' },
    { ref: 'SAK-7C09', name: 'مريم سامي', phone: '01112223334', seat: 'A5', paidAt: '2027-01-16T20:03:00', enteredAt: '2027-01-17T18:44:00' },
    { ref: 'SAK-9B22', name: 'كريم عبد الله', phone: '01223334445', seat: 'B3', paidAt: '2027-01-17T11:26:00', enteredAt: null },
    { ref: 'SAK-1D77', name: 'نور حسن', phone: '01555667788', seat: 'C6', paidAt: '2027-01-17T13:58:00', enteredAt: null },
    { ref: 'SAK-4E13', name: 'يوسف إبراهيم', phone: '01099887766', seat: 'D4', paidAt: '2027-01-17T16:02:00', enteredAt: null }
  ];

  var STORE_KEY = 'sakia-demo-v1';
  var SALT = 'sakia|whatsapp|tickets';

  /* ---------------------------- storage -------------------------------- */
  function readStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.orders)) return null;
      return d;
    } catch (e) { return null; }
  }

  function writeStore(data) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
  }

  function seed() {
    var orders = SEED_ORDERS.map(function (o, i) {
      return {
        ref: o.ref, name: o.name, phone: o.phone, seat: o.seat,
        price: EVENT.price, paidAt: o.paidAt, enteredAt: o.enteredAt,
        token: makeToken({ ref: o.ref, name: o.name, seat: o.seat, paidAt: o.paidAt })
      };
    });
    return { v: 1, orders: orders };
  }

  function getStore() {
    var d = readStore();
    if (!d) { d = seed(); writeStore(d); }
    return d;
  }

  function saveStore(d) { writeStore(d); }

  function soldSeats() {
    var d = getStore();
    return d.orders.map(function (o) { return o.seat; });
  }

  function addOrder(o) {
    var d = getStore();
    d.orders.push(o);
    saveStore(d);
    return d;
  }

  function findByRef(ref) {
    var d = getStore();
    for (var i = 0; i < d.orders.length; i++) if (d.orders[i].ref === ref) return d.orders[i];
    return null;
  }

  function markEntered(ref) {
    var d = getStore();
    var hit = null;
    for (var i = 0; i < d.orders.length; i++) {
      if (d.orders[i].ref === ref) {
        if (!d.orders[i].enteredAt) {
          d.orders[i].enteredAt = new Date().toISOString();
          hit = d.orders[i];
          saveStore(d);
          return { order: hit, already: false };
        }
        return { order: d.orders[i], already: true };
      }
    }
    return null;
  }

  /* ---------------------------- tokens --------------------------------- */
  function b64u(str) {
    return btoa(unescape(encodeURIComponent(str)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return decodeURIComponent(escape(atob(s)));
  }
  function shortHash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36).toUpperCase().slice(0, 6);
  }
  function makeToken(o) {
    var payload = { e: EVENT.id, s: o.seat, o: o.ref, n: o.name, t: o.paidAt };
    var body = b64u(JSON.stringify(payload));
    return body + '.' + shortHash(body + SALT);
  }
  function readToken(tok) {
    if (!tok || tok.indexOf('.') < 0) return null;
    var parts = tok.split('.');
    if (parts.length !== 2) return null;
    if (shortHash(parts[0] + SALT) !== parts[1]) return null;
    try { return JSON.parse(unb64u(parts[0])); } catch (e) { return null; }
  }
  function scanUrl(token) {
    return location.origin + location.pathname + '#/scan/' + token;
  }

  /* ---------------------------- helpers -------------------------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) { return n.toLocaleString('en-US'); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clockOf(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function nowClock() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function refCode() {
    var s = 'SAK-';
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (var i = 0; i < 4; i++) s += abc[Math.floor(Math.random() * abc.length)];
    return s;
  }
  function qrImg(text, px) {
    try {
      var q = qrcode(0, 'M');
      q.addData(text);
      q.make();
      return q.createDataURL(px || 6, 2);
    } catch (e) { return ''; }
  }
  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  /* ----------------------------- router -------------------------------- */
  var root = document.getElementById('app');

  function route() {
    var h = location.hash || '#/';
    var m = h.match(/^#\/scan\/(.+)$/);
    if (m) return renderScan(decodeURIComponent(m[1]));
    if (h === '#/gate') return renderGate();
    return renderBuyer();
  }

  window.addEventListener('hashchange', route);
  window.addEventListener('storage', function (e) {
    if (e.key === STORE_KEY && window.__gateRefresh) window.__gateRefresh();
  });

  /* ------------------------- shared icons ------------------------------ */
  var ICON_VERIFIED = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.2l2.3 1.8 2.9-.3 1 2.8 2.5 1.5-.9 2.8.9 2.8-2.5 1.5-1 2.8-2.9-.3L12 21.8l-2.3-1.8-2.9.3-1-2.8L3.3 16l.9-2.8-.9-2.8 2.5-1.5 1-2.8 2.9.3L12 2.2z" fill="#25d366"/><path d="M10.8 15.4l-2.6-2.6 1.1-1.1 1.5 1.5 3.9-3.9 1.1 1.1-5 5z" fill="#075e54"/></svg>';
  var ICON_SEND = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2.2 21l19.6-9L2.2 3l.02 7.1L17 12 2.22 13.9 2.2 21z"/></svg>';
  var ICON_GRID = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>';

  var ICON_PHONE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/></svg>';
  var ICON_CARD = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/></svg>';

  /* --------------------------- buyer chat ------------------------------ */
  var chatState = null;

  function renderBuyer() {
    root.innerHTML =
      '<div class="stage">' +
        '<div class="phone">' +
          '<div class="wa-top">' +
            '<div class="wa-avatar">س</div>' +
            '<div class="wa-id">' +
              '<div class="wa-name">ساقية الصاوي ' + ICON_VERIFIED + '</div>' +
              '<div class="wa-sub">حساب أعمال · بيرد في دقائق</div>' +
            '</div>' +
            '<div class="wa-actions">' +
              '<a href="#/gate" title="لوحة المنظّم" aria-label="لوحة المنظّم">' + ICON_GRID + '</a>' +
            '</div>' +
          '</div>' +
          '<div class="wa-body" id="chat" role="log" aria-live="polite"></div>' +
          '<div class="wa-composer">' +
            '<input class="wa-input" id="composer" placeholder="اكتب رسالة" autocomplete="off" aria-label="اكتب رسالة">' +
            '<button class="wa-send" id="send" aria-label="إرسال">' + ICON_SEND + '</button>' +
          '</div>' +
          '<div class="wa-foot">عرض توضيحي من the5vs — بيانات محفوظة في هذا المتصفح</div>' +
        '</div>' +
      '</div>';

    chatState = { step: 'start', seat: null, name: '', phone: '', method: 'wallet', busy: false, order: null };

    var input = document.getElementById('composer');
    var send = document.getElementById('send');
    function submit() {
      var v = input.value.trim();
      if (!v) return;
      input.value = '';
      handleUserText(v);
    }
    send.addEventListener('click', submit);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });

    chat('النهاردة');
    botSay('أهلاً بيك في <b>ساقية الصاوي</b>.<br><b>خالد الفايد</b> يوم ' + EVENT.dateLong + ' في قاعة النهر، الساعة 7 مساءً.<br>التذكرة 300 ج.م والمقاعد مرقّمة. نبدأ؟', 400)
      .then(function () {
        chatNode(eventCard());
        return botSay('التذكرة <b>300 ج.م</b> من غير رسوم. الحجز كله هنا في المحادثة: تختار كرسيك، تدفع، والتذكرة توصلك على نفس الشات.', 600);
      })
      .then(function () {
        quick([{ label: 'احجز تذكرة', primary: true, act: startBooking }, { label: 'مواعيد الحفلات', act: function () { handleUserText('مواعيد الحفلات'); } }, { label: 'الساقية فين؟', act: function () { handleUserText('الساقية فين'); } }]);
      });
  }

  function chat(text) {
    var body = document.getElementById('chat');
    if (!body) return;
    body.appendChild(el('<div class="daychip"><span>' + esc(text) + '</span></div>'));
    scrollChat();
  }

  function scrollChat() {
    var body = document.getElementById('chat');
    if (body) body.scrollTop = body.scrollHeight;
  }

  function chatNode(node) {
    var body = document.getElementById('chat');
    if (!body) return;
    var row = el('<div class="row in"></div>');
    row.appendChild(node);
    body.appendChild(row);
    scrollChat();
  }

  function bubble(inner, wide) {
    var b = el('<div class="bubble' + (wide ? ' wide' : '') + '"></div>');
    b.innerHTML = inner;
    return b;
  }

  function stamp(b) {
    var m = el('<div class="meta">' + nowClock() + '</div>');
    b.appendChild(m);
    return b;
  }

  function botSay(html, delay) {
    return new Promise(function (resolve) {
      var body = document.getElementById('chat');
      if (!body) return resolve();
      var row = el('<div class="row in"></div>');
      var b = bubble('<div class="typing"><i></i><i></i><i></i></div>');
      row.appendChild(b);
      body.appendChild(row);
      scrollChat();
      setTimeout(function () {
        b.innerHTML = html;
        stamp(b);
        scrollChat();
        resolve();
      }, delay || 550);
    });
  }

  function userSay(text) {
    var body = document.getElementById('chat');
    if (!body) return;
    var b = bubble('<p>' + esc(text) + '</p><div class="meta">' + nowClock() + ' <span class="ticks">✓✓</span></div>');
    var row = el('<div class="row out"></div>');
    row.appendChild(b);
    body.appendChild(row);
    scrollChat();
  }

  function clearQuick() {
    var body = document.getElementById('chat');
    if (!body) return;
    var old = body.querySelectorAll('.qr-row');
    for (var i = 0; i < old.length; i++) old[i].remove();
  }

  function quick(items) {
    var body = document.getElementById('chat');
    if (!body) return;
    var row = el('<div class="qr-row"></div>');
    items.forEach(function (it) {
      var b = el('<button class="qr-btn' + (it.primary ? ' primary' : '') + '" type="button">' + esc(it.label) + '</button>');
      b.addEventListener('click', function () { clearQuick(); it.act(); });
      row.appendChild(b);
    });
    body.appendChild(row);
    scrollChat();
  }

  function eventCard() {
    var b = bubble(
      '<div class="ev-card">' +
        '<div class="ev-poster">' +
          '<div class="ev-kicker">ساقية الصاوي · قاعة النهر</div>' +
          '<h2 class="ev-title">' + esc(EVENT.title) + '</h2>' +
          '<div class="ev-meta">' + esc(EVENT.dateLong) + ' · ' + esc(EVENT.time) + '<br>' + esc(EVENT.venue) + '</div>' +
        '</div>' +
        '<div class="ev-body">' +
          '<div class="ev-price"><b>300</b><span>ج.م للتذكرة · مقاعد مرقّمة</span></div>' +
          '<div style="margin-top:6px;font-size:11.5px;color:#64748b">' + esc(EVENT.area) + '</div>' +
        '</div>' +
      '</div>', true);
    return stamp(b);
  }

  /* --------------------------- booking flow ---------------------------- */
  function startBooking() {
    if (chatState.busy) return;
    userSay('احجز تذكرة');
    chatState.busy = true;
    botSay('دي <b>قاعة النهر</b> بمقاساتها المعلنة — 650 كرسي قصاد مسرح 12 متر. دوس على الكرسي، وبعدها شوف المنظر من مكانه.', 550).then(function () {
      chatState.busy = false;
      chatNode(seatMapWidget());
    });
  }

  function seatMapWidget() {
    var sold = soldSeats();
    var b = bubble(
      '<div class="hall3d">' +
        '<canvas id="hall3d" class="hall-canvas" aria-label="قاعة النهر بمنظور ثلاثي الأبعاد — اختار كرسي"></canvas>' +
        '<div class="hall-badge" id="hallBadge">منظر القاعة</div>' +
        '<div class="hall-tools">' +
          '<button type="button" class="hall-tool" data-view="hall">القاعة</button>' +
          '<button type="button" class="hall-tool" data-view="audience">من ناحية الجمهور</button>' +
        '</div>' +
        '<div class="hall-legend"><span><i class="lg-free"></i>متاح</span><span><i class="lg-sold"></i>محجوز</span><span><i class="lg-sel"></i>اختيارك</span></div>' +
      '</div>' +
      '<div class="hall-src">أبعاد المسرح (12 × 6 م، ارتفاعه 1 م) وسعة 650 كرسي من مخطط قاعة النهر الرسمي عند الساقية. توزيع الصفوف والأرضية <b>تقديري</b> — مش مخطط تنفيذي.</div>' +
      '<div class="seat-foot">' +
        '<div id="seatPick" class="seat-pick">دوس على كرسي في القاعة</div>' +
        '<div class="seat-acts">' +
          '<button class="qr-btn ghost2" id="seatView" type="button" disabled>شوف من الكرسي</button>' +
          '<button class="qr-btn primary" id="seatGo" type="button" disabled>كمّل</button>' +
        '</div>' +
      '</div>' +
      '<details class="seat-alt"><summary>مش شايف الكراسي؟ اكتب رقم المقعد</summary>' +
        '<div class="seat-alt-row"><input id="seatCode" dir="ltr" placeholder="C4" aria-label="رقم المقعد"><button type="button" id="seatCodeGo">اختار</button></div>' +
      '</details>', true);

    var canvas = b.querySelector('#hall3d');
    var pick = b.querySelector('#seatPick');
    var go = b.querySelector('#seatGo');
    var viewBtn = b.querySelector('#seatView');
    var badge = b.querySelector('#hallBadge');
    var hall = null;

    function setPicked(id, info) {
      chatState.seat = id;
      pick.innerHTML = '<b>' + esc(id) + '</b> — ' + info.dist.toFixed(1) + ' م من المسرح · زاوية ' +
        Math.round(info.angle) + '°';
      go.disabled = false; viewBtn.disabled = false;
      go.style.opacity = '1'; viewBtn.style.opacity = '1';
    }

    function showSeatView(id) {
      if (!hall) return;
      var info = hall.viewSeat(id);
      if (!info) return;
      badge.textContent = 'المنظر من مقعد ' + id;
      viewBtn.textContent = 'ارجع للقاعة';
      viewBtn.setAttribute('data-mode', 'seat');
    }

    function initHall() {
      if (!window.SAK3D) {
        pick.textContent = 'المتصفح ده مش بيدعم العرض ثلاثي الأبعاد — اكتب رقم المقعد تحت.';
        return;
      }
      try {
      hall = window.SAK3D.build({
        canvas: canvas,
        sold: sold,
        onPick: function (id) {
          var info = hall.info(id);
          setPicked(id, info);
          badge.textContent = 'منظر القاعة';
          viewBtn.textContent = 'شوف من الكرسي';
          viewBtn.setAttribute('data-mode', 'hall');
        },
        onSold: function (id) { pick.innerHTML = 'مقعد <b>' + esc(id) + '</b> محجوز — اختار غيره'; }
      });
      pick.textContent = 'دوس على كرسي في القاعة';
      } catch (err) {
        hall = null;
        pick.textContent = 'مش قادر أعرض القاعة ثلاثية الأبعاد على المتصفح ده — اكتب رقم المقعد تحت.';
      }
    }

    // three.js and the hall are loaded only when the buyer reaches the seat step,
    // so the first paint of the chat never waits for 600KB of 3D code
    function loadScript(src) {
      return new Promise(function (res, rej) {
        var el = document.createElement('script');
        el.src = src; el.async = true;
        el.onload = res; el.onerror = rej;
        document.head.appendChild(el);
      });
    }
    pick.textContent = 'بنجهّز القاعة…';
    (window.SAK3D ? Promise.resolve() : loadScript('three.min.js').then(function () { return loadScript('seats3d.js'); }))
      .then(initHall)
      .catch(function () {
        hall = null;
        pick.textContent = 'مش قادر أحمّل عرض القاعة — اكتب رقم المقعد تحت.';
      });

    b.querySelectorAll('.hall-tool').forEach(function (t) {
      t.addEventListener('click', function () {
        if (!hall) return;
        if (t.getAttribute('data-view') === 'hall') { hall.hall(); badge.textContent = 'منظر القاعة'; }
        else { hall.audience(); badge.textContent = 'من ناحية الجمهور'; }
        viewBtn.textContent = 'شوف من الكرسي';
        viewBtn.setAttribute('data-mode', 'hall');
      });
    });

    viewBtn.addEventListener('click', function () {
      if (!chatState.seat || !hall) return;
      if (viewBtn.getAttribute('data-mode') === 'seat') {
        hall.hall();
        badge.textContent = 'منظر القاعة';
        viewBtn.textContent = 'شوف من الكرسي';
        viewBtn.setAttribute('data-mode', 'hall');
      } else {
        showSeatView(chatState.seat);
      }
    });

    go.addEventListener('click', function () {
      if (!chatState.seat) return;
      go.disabled = true;
      confirmSeat(chatState.seat);
    });

    var codeInput = b.querySelector('#seatCode');
    b.querySelector('#seatCodeGo').addEventListener('click', function () {
      var v = (codeInput.value || '').trim().toUpperCase();
      if (!/^[A-Z](?:[1-9]|1[0-9]|2[0-5])$/.test(v)) { pick.textContent = 'رقم المقعد زي C4 — صف من A لـ Z ورقم من 1 لـ 25'; return; }
      if (sold.indexOf(v) >= 0) { pick.innerHTML = 'مقعد <b>' + esc(v) + '</b> محجوز — اختار غيره'; return; }
      if (!hall) return;
      var info = hall.select(v);
      if (!info) return;
      setPicked(v, info);
      hall.hall();
      badge.textContent = 'منظر القاعة';
    });

    setTimeout(function () { if (hall) hall.resize(); }, 60);
    return stamp(b);
  }

  function confirmSeat(seat) {
    userSay('مقعد ' + seat);
    botSay('مقعد <b>' + esc(seat) + '</b> — <b>300 ج.م</b>.<br>نكمّل الحجز؟', 500).then(function () {
      quick([
        { label: 'أيوه كمّل', primary: true, act: function () { askName(); } },
        { label: 'غيّر المقعد', act: function () { chatState.seat = null; startBooking(); } }
      ]);
    });
  }

  function askName() {
    userSay('أيوه كمّل');
    chatState.step = 'name';
    botSay('اسمك إيه؟ (الاسم اللي هيظهر على التذكرة)', 450).then(function () {
      var i = document.getElementById('composer');
      if (i) { i.placeholder = 'اكتب اسمك'; i.focus(); }
    });
  }

  function askPhone() {
    chatState.step = 'phone';
    botSay('رقم الموبايل؟ (عشان نبعتلك التذكرة عليه)', 450).then(function () {
      var i = document.getElementById('composer');
      if (i) { i.placeholder = '01xxxxxxxxx'; i.focus(); }
    });
  }

  function payStep() {
    chatState.step = 'pay';
    var b = bubble(
      '<div class="pay">' +
        '<div class="pay-head"><b>الدفع</b><span>آمن ومشفّر</span></div>' +
        '<div class="pay-line"><span>خالد الفايد — مقعد ' + esc(chatState.seat) + '</span><span>300 ج.م</span></div>' +
        '<div class="pay-line"><span>رسوم خدمة</span><span>0 ج.م</span></div>' +
        '<div class="pay-line total"><span>الإجمالي</span><span>300 ج.م</span></div>' +
        '<div class="pay-methods">' +
          '<button class="pm on" type="button" data-pm="wallet">' + ICON_PHONE + ' محفظة موبايل</button>' +
          '<button class="pm" type="button" data-pm="card">' + ICON_CARD + ' بطاقة بنكية</button>' +
        '</div>' +
        '<button class="qr-btn primary" id="payGo" type="button" style="width:100%;margin-top:10px;padding:11px">ادفع 300 ج.م</button>' +
        '<div class="pay-note">دفع محاكى للعرض — مفيش أي مبلغ بيتخصم.</div>' +
      '</div>', true);
    chatNode(stamp(b));

    b.querySelectorAll('.pm').forEach(function (p) {
      p.addEventListener('click', function () {
        b.querySelectorAll('.pm').forEach(function (x) { x.classList.remove('on'); });
        p.classList.add('on');
        chatState.method = p.getAttribute('data-pm');
      });
    });
    b.querySelector('#payGo').addEventListener('click', function () {
      var go = b.querySelector('#payGo');
      go.disabled = true;
      go.textContent = 'بيتم الدفع…';
      setTimeout(function () { finishPurchase(); }, 1100);
    });
  }

  function finishPurchase() {
    var ref = refCode();
    var order = {
      ref: ref, name: chatState.name, phone: chatState.phone, seat: chatState.seat,
      price: EVENT.price, paidAt: new Date().toISOString(), enteredAt: null, method: chatState.method
    };
    order.token = makeToken(order);
    addOrder(order);
    chatState.order = order;
    chatState.step = 'done';

    botSay('تم الدفع بنجاح.<br>تذكرتك جاهزة — دي اللي هتعرضها عند الباب.', 700).then(function () {
      chatNode(ticketWidget(order));
      var ci = document.getElementById('composer');
      if (ci) { ci.placeholder = 'اكتب رسالة'; }
      return botSay('الكود اللي في التذكرة هو اللي بيتقرأ عند البوابة. لو محتاج حاجة تانية أنا هنا.', 600);
    }).then(function () {
      quick([{ label: 'اعرض لوحة المنظّم', act: function () { location.hash = '#/gate'; } }]);
    });
  }

  function ticketWidget(order) {
    var url = scanUrl(order.token);
    var img = qrImg(url, 6);
    var rowLetter = (order.seat || '').replace(/[0-9]/g, '');
    var seatNo = (order.seat || '').replace(/[^0-9]/g, '');
    var b = bubble(
      '<div class="pass">' +
        '<div class="pass-head">' +
          '<div class="pass-brand">ساقية الصاوي<span>EL SAWY CULTUREWHEEL</span></div>' +
          '<div class="pass-kind">تذكرة دخول<b>ADMIT ONE</b></div>' +
        '</div>' +
        '<div class="pass-body">' +
          '<div class="pass-event">' +
            '<h3>' + esc(EVENT.title) + '</h3>' +
            '<div class="pass-when">' + esc(EVENT.dateLong) + ' · ' + esc(EVENT.time) + '</div>' +
            '<div class="pass-venue">' + esc(EVENT.venue) + '</div>' +
          '</div>' +
          '<div class="pass-seat">' +
            '<div class="ps-k">المقعد</div>' +
            '<div class="ps-v">' + esc(order.seat) + '</div>' +
            '<div class="ps-sub">صف ' + esc(rowLetter) + ' · رقم ' + esc(seatNo) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="pass-stub">' +
          '<div class="stub-l">' +
            '<div>رقم الحجز<b class="ticket-ref">' + esc(order.ref) + '</b></div>' +
            '<div>الفئة<b>أرضي</b></div>' +
            '<div>السعر<b>' + esc(String(EVENT.price || 300)) + ' ج.م</b></div>' +
          '</div>' +
          '<div class="stub-r"><span>يُقرأ مرة واحدة</span></div>' +
        '</div>' +
        '<div class="pass-qr">' +
          '<img src="' + img + '" alt="كود QR للتذكرة" width="150" height="150">' +
          '<small>امسح الكود عند البوابة — يُقرأ مرة واحدة فقط</small>' +
          '<div class="barcode"></div>' +
        '</div>' +
        '<div class="pass-foot">صادرة إلكترونياً · ساقية عبد المنعم الصاوي · غير قابلة للاسترداد أو التبديل</div>' +
      '</div>', true);
    return stamp(b);
  }

  /* ------------------------- free text handling ------------------------ */
  function handleUserText(text) {
    var t = text.trim();
    if (!t) return;
    userSay(t);

    if (chatState.step === 'name') {
      var parts = t.split(/\s+/).filter(Boolean);
      if (parts.length < 2) {
        botSay('الاسم على التذكرة لازم يكون اسمين على الأقل — زي ما هيتقال عند الباب.', 450);
        return;
      }
      chatState.name = t;
      askPhone();
      return;
    }
    if (chatState.step === 'phone') {
      var digits = t.replace(/[^\d]/g, '');
      if (!/^01\d{9}$/.test(digits)) {
        botSay('رقم الموبايل 11 رقم ويبدأ بـ 01 — مثال 01012345678.', 450);
        return;
      }
      chatState.phone = digits;
      botSay('تمام يا ' + esc(chatState.name.split(' ')[0]) + '، آخر خطوة: الدفع.', 450).then(payStep);
      return;
    }

    var low = t.toLowerCase();
    if (/مواعيد|حفلات|برنامج/.test(t)) {
      botSay('أقرب حفلات قاعة النهر:<br>• <b>خالد الفايد</b> — ' + esc(EVENT.dateLong) + '، 7:00 م، 300 ج.م<br>• <b>كاسيت باند</b> — 26 ديسمبر، 200 ج.م<br>• <b>الحضرة</b> — 27 ديسمبر، 250 ج.م<br><br>تحب تحجز في أنهي واحد؟', 600);
      return;
    }
    if (/فين|مكان|عنوان|لوكيشن/.test(t)) {
      botSay('الساقية في <b>آخر شارع 26 يوليو، الزمالك</b>، تحت كوبري 15 مايو على النيل.<br>أقرب مترو: البحوث، وفي باركنج جوه.', 550);
      return;
    }
    if (/سعر|كام|تذكرة|فلوس/.test(t)) {
      botSay('التذكرة <b>300 ج.م</b> ومفيش رسوم خدمة. المقاعد مرقّمة وبتختارها بنفسك من القاعة.', 550);
      return;
    }
    if (/مرسي|شكرا|تمام|تسلم/.test(t)) {
      botSay('العفو. لو عايز تحجز قولي "احجز تذكرة".', 450);
      return;
    }
    botSay('أنا بوت حجز الساقية. أقدر أحجزلك تذكرة لخالد الفايد، أقولك على الحفلات الجاية، أو أوصّفلك الطريق.', 550).then(function () {
      quick([{ label: 'احجز تذكرة', primary: true, act: startBooking }, { label: 'مواعيد الحفلات', act: function () { handleUserText('مواعيد الحفلات'); } }]);
    });
  }

  /* --------------------------- gate console ---------------------------- */
  function resolveCode(input) {
    var raw = String(input || '').trim();
    if (!raw) return { status: 'unknown', reason: 'empty' };
    var tok = raw;
    var m = raw.match(/#\/scan\/([^\s&]+)/);
    if (m) tok = decodeURIComponent(m[1]);
    var payload = readToken(tok);
    var order = null;
    if (payload && payload.o) order = findByRef(payload.o);
    if (!order) {
      var byRef = findByRef(raw.toUpperCase());
      if (byRef) order = byRef;
    }
    if (!order) return { status: 'unknown' };
    var res = markEntered(order.ref);
    if (!res) return { status: 'unknown' };
    return { status: res.already ? 'used' : 'ok', order: res.order };
  }

  function renderGate() {
    var d = getStore();
    var sold = d.orders.length;
    var revenue = sold * EVENT.price;
    var entered = d.orders.filter(function (o) { return !!o.enteredAt; }).length;
    var capacity = ROWS.length * PER_ROW;

    root.innerHTML =
      '<div class="gate">' +
        '<div class="gate-head">' +
          '<div class="gate-brand">' +
            '<div class="gate-logo">س</div>' +
            '<div>' +
              '<div class="gate-title">ساقية الصاوي · بوابة الدخول</div>' +
              '<div class="gate-sub">' + esc(EVENT.title) + ' — ' + esc(EVENT.dateLong) + ' · ' + esc(EVENT.time) + ' · ' + esc(EVENT.venue) + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;align-items:center">' +
            '<span class="pill live">متصل</span>' +
            '<a class="pill" href="#/">↩ تجربة الشراء</a>' +
          '</div>' +
        '</div>' +
        '<div class="stats">' +
          '<div class="stat brand"><div class="k">تذاكر متباعة</div><div class="v" id="stSold">' + sold + '<span class="u">من ' + capacity + '</span></div></div>' +
          '<div class="stat"><div class="k">الإيراد المحصّل</div><div class="v" id="stRev">' + money(revenue) + '<span class="u">ج.م</span></div></div>' +
          '<div class="stat ok"><div class="k">دخلوا القاعة</div><div class="v" id="stIn">' + entered + '</div></div>' +
          '<div class="stat"><div class="k">لسه بره</div><div class="v" id="stOut">' + (sold - entered) + '</div></div>' +
        '</div>' +
        '<div class="scan">' +
          '<h2>امسح تذكرة</h2>' +
          '<p>امسح كود QR بكاميرا الموبايل، أو الصق كود التذكرة هنا. كل تذكرة بتتقرأ مرة واحدة بس.</p>' +
          '<form class="scan-form" id="scanForm" autocomplete="off">' +
            '<input class="scan-input" id="scanInput" placeholder="SAK-XXXX" dir="ltr" aria-label="كود التذكرة">' +
            '<button class="scan-go" type="submit">تحقق</button>' +
          '</form>' +
          '<div class="scan-hint">جرّب: امسح نفس الكود مرتين — المرة التانية هتقول إن التذكرة اتستخدمت.</div>' +
        '</div>' +
        '<div id="scanResult"></div>' +
        '<div class="table-card">' +
          '<div class="table-head"><h3>الحجوزات (<span id="tblCount">' + sold + '</span>)</h3>' +
            '<button class="ghost" id="resetBtn" type="button">تصفير بيانات العرض</button></div>' +
          '<div id="tblWrap">' + tableHtml(d.orders) + '</div>' +
        '</div>' +
        '<div class="demo-note">نسخة عرض توضيحية — <b>the5vs</b> · بيانات الحجوزات محفوظة في المتصفح ده.<br>في النسخة الحقيقية التذاكر بتتخزن على سيرفر، والماسح بيشتغل على أكتر من موبايل.</div>' +
      '</div>';

    var form = document.getElementById('scanForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = document.getElementById('scanInput');
      var v = input.value.trim();
      if (!v) return;
      input.value = '';
      doScan(v);
    });

    document.getElementById('resetBtn').addEventListener('click', function () {
      if (!window.confirm('هيتم مسح كل الحجوزات وترجع بيانات العرض الأصلية. تكمل؟')) return;
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      renderGate();
    });

    document.getElementById('tblWrap').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-scan-ref]');
      if (!btn) return;
      doScan(btn.getAttribute('data-scan-ref'));
    });

    window.__gateRefresh = function () {
      if (location.hash !== '#/gate') { window.__gateRefresh = null; return; }
      var dd = getStore();
      var s2 = dd.orders.length;
      var e2 = dd.orders.filter(function (o) { return !!o.enteredAt; }).length;
      var set = function (id, v) { var n = document.getElementById(id); if (n) n.innerHTML = v; };
      set('stSold', s2 + '<span class="u">من ' + capacity + '</span>');
      set('stRev', money(s2 * EVENT.price) + '<span class="u">ج.م</span>');
      set('stIn', e2);
      set('stOut', s2 - e2);
      set('tblCount', s2);
      var w = document.getElementById('tblWrap');
      if (w) w.innerHTML = tableHtml(dd.orders);
    };
  }

  function doScan(code) {
    var res = resolveCode(code);
    var box = document.getElementById('scanResult');
    if (!box) return;
    if (res.status === 'ok') {
      box.innerHTML = resultHtml('ok', 'دخول مسموح', esc(res.order.name) + ' — مقعد <b>' + esc(res.order.seat) + '</b> · ' + esc(res.order.ref) + '<br>اتسجلت الساعة ' + nowClock());
    } else if (res.status === 'used') {
      box.innerHTML = resultHtml('used', 'تذكرة مستخدمة', 'التذكرة دي اتقرأت قبل كده — أول دخول ' + clockOf(res.order.enteredAt) + '<br>' + esc(res.order.name) + ' — مقعد <b>' + esc(res.order.seat) + '</b>');
    } else {
      box.innerHTML = resultHtml('unknown', 'كود غير معروف', 'مفيش تذكرة بالكود ده في حجوزات الحفلة.');
    }
    if (window.__gateRefresh) window.__gateRefresh();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resultHtml(kind, title, sub) {
    var ico = kind === 'ok' ? '✓' : kind === 'used' ? '✕' : '?';
    return '<div class="result ' + kind + '"><div class="ico">' + ico + '</div><div><div class="rt">' + title + '</div><div class="rs">' + sub + '</div></div></div>';
  }

  function tableHtml(orders) {
    if (!orders.length) return '<div class="empty">مفيش حجوزات لسه. جرّب تحجز تذكرة من المحادثة.</div>';
    var rows = orders.slice().sort(function (a, b) { return new Date(b.paidAt) - new Date(a.paidAt); }).map(function (o) {
      var tag = o.enteredAt
        ? '<span class="tag in">● دخل ' + clockOf(o.enteredAt) + '</span>'
        : '<span class="tag out">● لسه بره</span>';
      return '<tr>' +
        '<td><span class="seat-chip">' + esc(o.seat) + '</span></td>' +
        '<td><b>' + esc(o.name) + '</b><div class="muted ticket-ref">' + esc(o.ref) + '</div></td>' +
        '<td class="muted" data-col="phone" style="direction:ltr;text-align:right">' + esc(o.phone) + '</td>' +
        '<td data-col="pay">' + money(o.price) + ' ج.م<div class="muted">' + clockOf(o.paidAt) + '</div></td>' +
        '<td>' + tag + '</td>' +
        '<td><button class="ghost" type="button" data-scan-ref="' + esc(o.ref) + '">تحقق</button></td>' +
      '</tr>';
    }).join('');
    return '<table><thead><tr><th>المقعد</th><th>الاسم</th><th data-col="phone">الموبايل</th><th data-col="pay">الدفع</th><th>الحالة</th><th><span class="sr">إجراء</span></th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  /* ---------------------------- scan page ------------------------------ */
  function renderScan(token) {
    var res = resolveCode(token);
    var cls = res.status === 'ok' ? 'ok' : res.status === 'used' ? 'used' : 'unknown';
    var ico = cls === 'ok' ? '✓' : cls === 'used' ? '✕' : '?';
    var title = cls === 'ok' ? 'دخول مسموح' : cls === 'used' ? 'تذكرة مستخدمة' : 'تذكرة غير معروفة';
    var sub = cls === 'ok'
      ? 'التذكرة صالحة — سجّلنا الدخول دلوقتي.'
      : cls === 'used'
        ? 'التذكرة دي اتقرأت قبل كده. أول دخول: ' + clockOf(res.order.enteredAt)
        : 'الكود مش مطابق لأي تذكرة في حجوزات الحفلة.';

    var det = '';
    if (res.order) {
      det = '<div class="det">' +
        '<div><span>الاسم</span><b>' + esc(res.order.name) + '</b></div>' +
        '<div><span>المقعد</span><b>' + esc(res.order.seat) + '</b></div>' +
        '<div><span>الحفلة</span><b>' + esc(EVENT.title) + '</b></div>' +
        '<div><span>التاريخ</span><b>' + esc(EVENT.dateLong) + '</b></div>' +
        '<div><span>رقم الحجز</span><b class="ticket-ref">' + esc(res.order.ref) + '</b></div>' +
      '</div>';
    }

    root.innerHTML =
      '<div class="scanpage ' + cls + '">' +
        '<div class="card">' +
          '<div class="big">' + ico + '</div>' +
          '<h1>' + title + '</h1>' +
          '<p>' + sub + '</p>' +
          det +
          '<a class="back" href="#/gate">افتح لوحة المنظّم ←</a>' +
        '</div>' +
      '</div>';
  }

  /* ------------------------------- boot -------------------------------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', route);
  } else {
    route();
  }
})();
