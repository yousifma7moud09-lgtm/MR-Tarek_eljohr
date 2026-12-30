/* ع الفحم — حجز الترابيزات (reservations only) */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://xgxxgfdklaemntqzatfo.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_T8wAbIbya4lWB89QqAddrA_WP0X9xhf';
  var LOGIN_EMAIL = 'yousifma7moud09+tarekhall@gmail.com';

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  var $app = document.getElementById('app');

  var STATUS = {
    booked: { label: 'محجوز', cls: 'hm-chip-warn' },
    seated: { label: 'قاعد', cls: 'hm-chip-bad' },
    done: { label: 'خلص', cls: 'hm-chip-ok' },
    cancelled: { label: 'ملغي', cls: 'hm-chip-info' }
  };
  var OPEN_STATUS = { booked: 1, seated: 1 };

  var state = {
    session: null,
    screen: 'main',
    staff: [],
    staffEdit: null,
    staffForm: { name: '', phone: '' },
    menu: [],
    menuEdit: null,
    menuForm: { section: '', name: '', price: '', description: '' },
    date: todayISO(),
    tables: [],
    bookings: [],
    search: '',
    manage: false,
    editing: null,
    form: { table_id: '', customer: '', phone: '', date: '', time: '', people: '', deposit: 'no', amount: '', note: '', taken_by: '' },
    busy: false,
    error: '',
    flash: '',
    theme: localStorage.getItem('te-theme') || 'light'
  };

  /* ---------- helpers ---------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function todayISO(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
  function fmtTime(t) {
    if (!t) return '';
    var p = String(t).split(':');
    var h = parseInt(p[0], 10), m = parseInt(p[1] || '0', 10);
    var ap = h < 12 ? 'ص' : 'م';
    var hh = h % 12 === 0 ? 12 : h % 12;
    return hh + ':' + pad(m) + ' ' + ap;
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso + 'T00:00:00');
    var days = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
    var months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()];
  }
  function minutesOf(t) { if (!t) return 0; var p = String(t).split(':'); return parseInt(p[0], 10) * 60 + parseInt(p[1] || '0', 10); }
  function num(v) { var n = parseInt(v, 10); return isFinite(n) ? n : 0; }
  function byName(a, b) {
    var na = parseInt(a.name, 10), nb = parseInt(b.name, 10);
    if (isFinite(na) && isFinite(nb) && na !== nb) return na - nb;
    return String(a.name).localeCompare(String(b.name), 'ar');
  }
  function openBookings(list) { return (list || []).filter(function (b) { return OPEN_STATUS[b.status]; }); }
  function bookingsOfTable(id) {
    return openBookings(state.bookings.filter(function (b) { return b.table_id === id; }))
      .sort(function (a, b) { return minutesOf(a.time) - minutesOf(b.time); });
  }
  function tableStatus(id) {
    var list = bookingsOfTable(id);
    if (!list.length) return { key: 'free', label: 'فاضية', cls: 'hm-chip-ok', booking: null, extra: 0 };
    var seated = list.filter(function (b) { return b.status === 'seated'; });
    var b = seated.length ? seated[0] : list[0];
    return {
      key: b.status === 'seated' ? 'busy' : 'booked',
      label: b.status === 'seated' ? 'مشغولة' : 'محجوزة',
      cls: b.status === 'seated' ? 'hm-chip-bad' : 'hm-chip-warn',
      booking: b,
      extra: list.length - 1
    };
  }

  /* ---------- timers ---------- */
  function targetTs(b) {
    if (!b || !b.date || !b.time) return null;
    var t = new Date(b.date + 'T' + String(b.time).slice(0, 5) + ':00').getTime();
    return isFinite(t) ? t : null;
  }
  function minsText(ms) {
    var m = Math.floor(ms / 60000);
    if (m < 60) return m + ' دقيقة';
    var h = Math.floor(m / 60), r = m % 60;
    return h + ' ساعة' + (r ? ' و ' + r + ' دقيقة' : '');
  }
  function timerState(b) {
    var now = Date.now();
    if (b.status === 'seated') {
      var since = b.seated_at ? new Date(b.seated_at).getTime() : (b.updated_at ? new Date(b.updated_at).getTime() : null);
      if (!since) return null;
      return { cls: 'sit', text: 'قاعد من ' + minsText(Math.max(0, now - since)) };
    }
    if (b.status !== 'booked') return null;
    var t = targetTs(b);
    if (!t) return null;
    var d = t - now;
    if (d > 60000) return { cls: 'wait', text: 'باقي ' + minsText(d) };
    if (d > -60000) return { cls: 'wait', text: 'الميعاد دلوقتي' };
    return { cls: 'late', text: 'مضى على الميعاد ' + minsText(-d) };
  }
  function timerHtml(b) {
    var s = timerState(b);
    if (!s) return '';
    return '<div class="hm-timer-big ' + s.cls + '" data-timer="1" data-id="' + esc(b.id) + '">' + esc(s.text) + '</div>';
  }
  function tickTimers() {
    var els = document.querySelectorAll('[data-timer]');
    for (var i = 0; i < els.length; i++) {
      var id = els[i].getAttribute('data-id'), b = null;
      for (var j = 0; j < state.bookings.length; j++) if (state.bookings[j].id === id) { b = state.bookings[j]; break; }
      if (!b) continue;
      var s = timerState(b);
      if (!s) continue;
      els[i].className = 'hm-timer-big ' + s.cls;
      els[i].textContent = s.text;
    }
  }

  /* ---------- data ---------- */
  function loadAll() {
    return Promise.all([
      sb.from('hall_tables').select('id,name'),
      sb.from('reservations').select('*').eq('date', state.date).order('time', { ascending: true }),
      sb.from('hall_staff').select('*').order('name', { ascending: true }),
      sb.from('menu_items').select('*').order('section', { ascending: true }).order('sort', { ascending: true })
    ]).then(function (res) {
      if (res[0].error) throw res[0].error;
      if (res[1].error) throw res[1].error;
      if (res[2].error) throw res[2].error;
      state.tables = (res[0].data || []).slice().sort(byName);
      state.bookings = res[1].data || [];
      state.staff = res[2].data || [];
      state.menu = (res[3] && res[3].data) || [];
      state.error = '';
    }).catch(function (e) {
      state.error = 'مش قادر يجيب البيانات: ' + (e && e.message ? e.message : e);
    });
  }

  var pollTimer = null;
  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(function () {
      if (document.hidden || state.busy) return;
      loadAll().then(render);
    }, 20000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) loadAll().then(render);
    });
  }

  function subscribeLive() {
    try {
      sb.channel('res-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, function () {
          loadAll().then(render);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'hall_tables' }, function () {
          loadAll().then(render);
        })
        .subscribe();
    } catch (e) { /* polling covers it */ }
  }

  /* ---------- auth ---------- */
  function start() {
    sb.auth.getSession().then(function (r) {
      state.session = r && r.data ? r.data.session : null;
      if (state.session) {
        loadAll().then(render).then(function () { startPolling(); subscribeLive(); });
      } else {
        render();
      }
    });
  }

  function login(code) {
    if (!code) { state.error = 'اكتب كود الدخول'; render(); return; }
    state.busy = true; state.error = '';
    render();
    sb.auth.signInWithPassword({ email: LOGIN_EMAIL, password: code }).then(function (r) {
      state.busy = false;
      if (r.error) {
        state.error = 'الكود غلط. جرّب تاني.';
        render();
        return;
      }
      state.session = r.data.session;
      return loadAll().then(function () {
        render();
        startPolling();
        subscribeLive();
      });
    }).catch(function (e) {
      state.busy = false;
      state.error = 'مشكلة في الاتصال: ' + (e && e.message ? e.message : e);
      render();
    });
  }

  function logout() {
    sb.auth.signOut().then(function () {
      state.session = null;
      state.tables = [];
      state.bookings = [];
      render();
    });
  }

  /* ---------- actions ---------- */
  function saveBooking() {
    var f = state.form;
    if (!f.table_id) { state.error = 'اختار ترابيزة'; render(); return; }
    if (!f.customer.trim()) { state.error = 'اكتب اسم العميل'; render(); return; }
    if (!f.date) { state.error = 'اختار التاريخ'; render(); return; }
    if (!f.time) { state.error = 'اختار الميعاد'; render(); return; }

    if (!state.editing) {
      var clash = bookingsOfTable(f.table_id).filter(function (b) {
        return Math.abs(minutesOf(b.time) - minutesOf(f.time)) < 120;
      })[0];
      if (clash) {
        var ok = window.confirm('ترابيزة ' + tableName(f.table_id) + ' عليها حجز الساعة ' + fmtTime(clash.time) +
          ' لـ ' + (clash.customer || 'عميل') + '.\nتحجز عليها في نفس الوقت ده كمان؟');
        if (!ok) return;
      }
    }

    var payload = {
      table_id: f.table_id,
      customer: f.customer.trim(),
      phone: f.phone.trim() || null,
      people: f.people ? num(f.people) : null,
      date: f.date,
      time: f.time,
      deposit: f.deposit === 'yes',
      deposit_amount: f.deposit === 'yes' && f.amount !== '' ? Number(f.amount) : null,
      note: f.note.trim() || null,
      taken_by: f.taken_by || null
    };

    state.busy = true; state.error = ''; render();

    var req;
    if (state.editing) {
      req = sb.from('reservations').update(payload).eq('id', state.editing);
    } else {
      payload.id = uid();
      payload.status = 'booked';
      req = sb.from('reservations').insert(payload);
    }
    req.then(function (r) {
      state.busy = false;
      if (r.error) { state.error = 'الحفظ فشل: ' + r.error.message; render(); return; }
      state.flash = state.editing ? 'تم تعديل الحجز' : 'تم الحجز';
      state.editing = null;
      resetForm();
      state.date = payload.date;
      return loadAll().then(render);
    }).catch(function (e) {
      state.busy = false;
      state.error = 'الحفظ فشل: ' + (e && e.message ? e.message : e);
      render();
    });
  }

  function setStatus(id, status) {
    state.busy = true; render();
    var patch = { status: status };
    if (status === 'seated') patch.seated_at = new Date().toISOString();
    sb.from('reservations').update(patch).eq('id', id).then(function (r) {
      state.busy = false;
      if (r.error) { state.error = 'التحديث فشل: ' + r.error.message; render(); return; }
      state.flash = 'تم التحديث';
      return loadAll().then(render);
    });
  }

  function removeBooking(id) {
    if (!window.confirm('تحذف الحجز ده نهائي؟')) return;
    state.busy = true; render();
    sb.from('reservations').delete().eq('id', id).then(function (r) {
      state.busy = false;
      if (r.error) { state.error = 'الحذف فشل: ' + r.error.message; render(); return; }
      state.flash = 'تم حذف الحجز';
      return loadAll().then(render);
    });
  }

  function editBooking(id) {
    var b = state.bookings.filter(function (x) { return x.id === id; })[0];
    if (!b) return;
    state.editing = id;
    state.form = {
      table_id: b.table_id || '',
      customer: b.customer || '',
      phone: b.phone || '',
      date: b.date || state.date,
      time: (b.time || '').slice(0, 5),
      people: b.people ? String(b.people) : '',
      deposit: b.deposit ? 'yes' : 'no',
      amount: b.deposit_amount != null ? String(b.deposit_amount) : '',
      note: b.note || '',
      taken_by: b.taken_by || ''
    };
    state.screen = 'main';
    state.error = '';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetForm() {
    state.form = { table_id: '', customer: '', phone: '', date: state.date, time: '', people: '', deposit: 'no', amount: '', note: '', taken_by: '' };
  }

  function tableName(id) {
    var t = state.tables.filter(function (x) { return x.id === id; })[0];
    return t ? t.name : '?';
  }

  function addTable() {
    var n = state.tables.length + 1;
    var name = window.prompt('رقم أو اسم الترابيزة الجديدة', String(n));
    if (!name || !name.trim()) return;
    state.busy = true; render();
    sb.from('hall_tables').insert({ id: 't-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5), name: name.trim(), busy: false, res: null })
      .then(function (r) {
        state.busy = false;
        if (r.error) { state.error = 'إضافة الترابيزة فشلت: ' + r.error.message; render(); return; }
        return loadAll().then(render);
      });
  }

  function renameTable(id) {
    var t = state.tables.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    var name = window.prompt('اسم الترابيزة', t.name);
    if (!name || !name.trim() || name === t.name) return;
    sb.from('hall_tables').update({ name: name.trim() }).eq('id', id).then(function () { return loadAll().then(render); });
  }

  function deleteTable(id) {
    if (!window.confirm('تحذف ترابيزة ' + tableName(id) + '؟ الحجوزات اللي عليها هتفضل في السجل.')) return;
    sb.from('hall_tables').delete().eq('id', id).then(function () { return loadAll().then(render); });
  }

  /* ---------- render ---------- */
  function render() {
    $app.setAttribute('data-theme', state.theme === 'dark' ? 'dark' : 'light');
    if (!state.session) { $app.innerHTML = viewLogin(); return; }
    $app.innerHTML = viewApp();
    bindForm();
  }

  function viewLogin() {
    return '' +
      '<div class="hm-center"><div class="hm-auth-card">' +
      '<img class="hm-logo" src="./icon-192.png" alt="ع الفحم" />' +
      '<div class="hm-brand-name" style="text-align:center">ع الفحم</div>' +
      '<h1>حجز الترابيزات</h1>' +
      '<p class="hm-muted">اكتب كود الدخول بتاع الصالة</p>' +
      '<input class="hm-input" id="code" type="password" inputmode="text" placeholder="كود الدخول" autocomplete="current-password" />' +
      '<button class="hm-btn-primary" data-act="login"' + (state.busy ? ' disabled' : '') + '>' + (state.busy ? '...' : 'دخول') + '</button>' +
      (state.error ? '<p class="hm-error">' + esc(state.error) + '</p>' : '') +
      '</div></div>';
  }

  function viewApp() {
    var open = openBookings(state.bookings);
    var free = 0, booked = 0, busy = 0;
    state.tables.forEach(function (t) {
      var s = tableStatus(t.id);
      if (s.key === 'free') free++; else if (s.key === 'busy') busy++; else booked++;
    });

    return '' +
      '<div class="hm-dash">' +
      '<div class="hm-card hm-top">' +
        '<div class="hm-brand">' +
          '<img class="hm-logo-sm" src="./icon-192.png" alt="ع الفحم" />' +
          '<div><div class="hm-brand-name">ع الفحم</div>' +
          '<div class="hm-muted hm-small">حجز الترابيزات</div></div>' +
        '</div>' +
        '<div class="hm-top-actions">' +
          '<span class="hm-chip hm-chip-role">' + open.length + ' حجز</span>' +
          (state.screen === 'main'
            ? '<button class="hm-btn-soft" data-act="screen" data-screen="menu">المنيو</button>' +
              '<button class="hm-btn-soft" data-act="screen" data-screen="staff">موظفين الحجز</button>'
            : '<button class="hm-btn-soft" data-act="screen" data-screen="main">رجوع للحجز</button>') +
          '<button class="hm-icon-btn" data-act="theme" title="الوضع الليلي">' + (state.theme === 'dark' ? '☀️' : '🌙') + '</button>' +
          '<button class="hm-btn-ghost" data-act="logout">خروج</button>' +
        '</div>' +
      '</div>' +

      '<div class="hm-card">' +
        '<div class="hm-top">' +
          '<div class="hm-row-main">' +
            '<span class="hm-flabel" style="margin:0">التاريخ' +
            '<input type="date" class="hm-input hm-date" id="day" value="' + esc(state.date) + '" /></span>' +
            '<button class="hm-btn-soft" data-act="today">النهاردة</button>' +
          '</div>' +
          '<div class="hm-muted hm-small">' + esc(fmtDate(state.date)) + '</div>' +
        '</div>' +
        '<div class="hm-chips-row" style="margin-top:10px;margin-bottom:0">' +
          '<span class="hm-chip hm-chip-ok">فاضية: ' + free + '</span>' +
          '<span class="hm-chip hm-chip-warn">محجوزة: ' + booked + '</span>' +
          '<span class="hm-chip hm-chip-bad">مشغولة: ' + busy + '</span>' +
        '</div>' +
      '</div>' +

      (state.error ? '<p class="hm-error">' + esc(state.error) + '</p>' : '') +
      (state.flash ? '<p class="hm-ok">' + esc(state.flash) + '</p>' : '') +

      (state.screen === 'staff' ? viewStaff() : (state.screen === 'menu' ? viewMenu() : (viewTables() + viewList()))) +
      '</div>';
  }

  function viewForm() {
    var f = state.form;
    var staffOpts = state.staff.filter(function (s) { return s.active !== false; }).map(function (s) {
      return '<option value="' + esc(s.name) + '"' + (f.taken_by === s.name ? ' selected' : '') + '>' + esc(s.name) + '</option>';
    }).join('');
    var staffSelect = '<select class="hm-input" id="f-taken"><option value="">مين حجز؟ (اختياري)</option>' + staffOpts + '</select>';
    var opts = '<option value="">اختار ترابيزة…</option>' + state.tables.map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (f.table_id === t.id ? ' selected' : '') + '>ترابيزة ' + esc(t.name) + '</option>';
    }).join('');

    return '' +
      '<div class="hm-card" id="booking-card">' +
        '<div class="hm-card-title">' + (state.editing ? 'تعديل الحجز' : 'حجز جديد') + '</div>' +
        '<div class="hm-form">' +
          '<select class="hm-input" id="f-table">' + opts + '</select>' +
          '<input class="hm-input" id="f-customer" placeholder="اسم العميل" value="' + esc(f.customer) + '" />' +
          '<input class="hm-input" id="f-phone" placeholder="رقم الموبايل" inputmode="tel" value="' + esc(f.phone) + '" />' +
          '<span class="hm-flabel" style="margin:0">التاريخ <input type="date" class="hm-input hm-date" id="f-date" value="' + esc(f.date) + '" /></span>' +
          '<span class="hm-flabel" style="margin:0">الميعاد <input type="time" class="hm-input hm-date" id="f-time" value="' + esc(f.time) + '" /></span>' +
          '<input type="number" class="hm-input" id="f-people" min="1" inputmode="numeric" placeholder="عدد الأفراد" value="' + esc(f.people) + '" />' +
          '<select class="hm-input" id="f-deposit">' +
            '<option value="no"' + (f.deposit !== 'yes' ? ' selected' : '') + '>بدون عربون</option>' +
            '<option value="yes"' + (f.deposit === 'yes' ? ' selected' : '') + '>عربون مدفوع</option>' +
          '</select>' +
          '<input type="number" class="hm-input" id="f-amount" min="0" inputmode="numeric" placeholder="مبلغ العربون (اختياري)" value="' + esc(f.amount) + '"' + (f.deposit === 'yes' ? '' : ' style="display:none"') + ' />' +
          '<input class="hm-input" id="f-note" placeholder="ملاحظات (اختياري)" value="' + esc(f.note) + '" />' +
          staffSelect +
          '<button class="hm-btn-primary hm-btn-inline" data-act="save"' + (state.busy ? ' disabled' : '') + '>' + (state.editing ? 'حفظ التعديل' : 'احجز') + '</button>' +
          (state.editing ? '<button class="hm-btn-ghost" data-act="cancel-edit">إلغاء التعديل</button>' : '') +
        '</div>' +
      '</div>';
  }

  function viewTables() {
    return viewForm() +
      '<div class="hm-grid">' + state.tables.map(function (t) {
        var s = tableStatus(t.id);
        var b = s.booking;
        var detail = '';
        if (b) {
          detail = '<div class="hm-res">' +
            '<p class="hm-muted hm-small">' + esc(b.customer || 'عميل') +
              (b.people ? ' — ' + esc(b.people) + ' فرد' : '') +
              ' — الساعة ' + esc(fmtTime(b.time)) +
              (b.deposit ? ' — عربون مدفوع' + (b.deposit_amount ? ' (' + esc(b.deposit_amount) + ' ج)' : '') : ' — بدون عربون') +
            '</p>' +
            (b.taken_by ? '<p class="hm-muted hm-small">👤 حجز: ' + esc(b.taken_by) + '</p>' : '') +
            timerHtml(b) +
            (b.phone ? '<p class="hm-muted hm-small">📞 <a href="tel:' + esc(b.phone) + '">' + esc(b.phone) + '</a></p>' : '') +
            (b.note ? '<p class="hm-muted hm-small">📝 ' + esc(b.note) + '</p>' : '') +
            (s.extra > 0 ? '<p class="hm-muted hm-small">+ ' + s.extra + ' حجز كمان على نفس الترابيزة</p>' : '') +
            '</div>';
        }
        var actions = '';
        if (state.manage) {
          actions = '<div class="hm-item-actions">' +
            '<button class="hm-btn-soft" data-act="rename-table" data-id="' + esc(t.id) + '">تغيير الاسم</button>' +
            '<button class="hm-btn-ghost" data-act="del-table" data-id="' + esc(t.id) + '">مسح</button>' +
            '</div>';
        } else if (b) {
          actions = '<div class="hm-item-actions">' +
            (b.status === 'booked' ? '<button class="hm-btn-soft" data-act="status" data-id="' + esc(b.id) + '" data-status="seated">العميل وصل</button>' : '') +
            (b.status === 'seated' ? '<button class="hm-btn-soft" data-act="status" data-id="' + esc(b.id) + '" data-status="done">خلص وفضّي</button>' : '') +
            '<button class="hm-btn-ghost" data-act="edit" data-id="' + esc(b.id) + '">تعديل</button>' +
            '<button class="hm-btn-ghost" data-act="cancel" data-id="' + esc(b.id) + '">إلغاء الحجز</button>' +
            '</div>';
        } else {
          actions = '<div class="hm-item-actions">' +
            '<button class="hm-btn-soft" data-act="pick-table" data-id="' + esc(t.id) + '">احجز الترابيزة دي</button>' +
            '</div>';
        }
        return '<div class="hm-item">' +
          '<div class="hm-item-head"><span class="hm-item-name">ترابيزة ' + esc(t.name) + '</span>' +
          '<span class="hm-chip ' + s.cls + '">' + s.label + '</span></div>' +
          detail + actions + '</div>';
      }).join('') + '</div>' +
      '<div class="hm-form">' +
        '<button class="hm-btn-soft hm-btn-inline" data-act="add-table">+ إضافة ترابيزة</button>' +
        '<button class="hm-btn-ghost" data-act="manage">' + (state.manage ? 'خلصت الإدارة' : 'إدارة الترابيزات') + '</button>' +
      '</div>';
  }

  function viewMenu() {
    var groups = {};
    state.menu.forEach(function (m) {
      var k = m.section || 'من غير قسم';
      (groups[k] = groups[k] || []).push(m);
    });
    var body = Object.keys(groups).map(function (sec) {
      var rows = groups[sec].map(function (m) {
        return '<div class="hm-row">' +
          '<div class="hm-row-main">' +
            '<span class="hm-item-name">' + esc(m.name) + '</span>' +
            (m.price != null ? '<span class="hm-chip hm-chip-ok">' + esc(m.price) + ' ج</span>' : '<span class="hm-chip hm-chip-warn">السعر لسه</span>') +
          '</div>' +
          (m.description ? '<div class="hm-row-main"><span class="hm-muted hm-small">' + esc(m.description) + '</span></div>' : '') +
          '<div class="hm-item-actions">' +
            '<button class="hm-btn-soft" data-act="menu-edit" data-id="' + esc(m.id) + '">تعديل</button>' +
            '<button class="hm-btn-ghost" data-act="menu-del" data-id="' + esc(m.id) + '">حذف</button>' +
          '</div>' +
        '</div>';
      }).join('');
      return '<div class="hm-card" style="margin-top:12px"><div class="hm-card-title">' + esc(sec) + '</div>' + rows + '</div>';
    }).join('');

    var f = state.menuForm;
    var missing = state.menu.filter(function (m) { return m.price == null; }).length;

    return '<div class="hm-card">' +
      '<div class="hm-card-title">منيو ع الفحم</div>' +
      (missing ? '<p class="hm-muted hm-small">في ' + missing + ' صنف من غير سعر — اضغط «تعديل» جنب الصنف وتكتب السعر.</p>' : '') +
      '<div class="hm-form">' +
        '<input class="hm-input" id="m-section" placeholder="القسم (مشويات / مقبلات …)" value="' + esc(f.section) + '" />' +
        '<input class="hm-input" id="m-name" placeholder="اسم الصنف" value="' + esc(f.name) + '" />' +
        '<input class="hm-input" id="m-price" type="number" min="0" inputmode="decimal" placeholder="السعر (ج)" value="' + esc(f.price) + '" />' +
        '<input class="hm-input" id="m-desc" placeholder="وصف قصير (اختياري)" value="' + esc(f.description) + '" />' +
        '<button class="hm-btn-primary hm-btn-inline" data-act="menu-save"' + (state.busy ? ' disabled' : '') + '>' + (state.menuEdit ? 'حفظ التعديل' : 'إضافة صنف') + '</button>' +
        (state.menuEdit ? '<button class="hm-btn-ghost" data-act="menu-cancel">إلغاء</button>' : '') +
      '</div>' +
      '</div>' +
      (body || '<p class="hm-muted hm-small">المنيو فاضي — ضيف أول صنف من الفورم فوق.</p>');
  }

  function saveMenu() {
    var f = state.menuForm;
    if (!f.name || !f.name.trim()) { state.error = 'اكتب اسم الصنف'; render(); return; }
    var payload = {
      section: f.section.trim() || 'من غير قسم',
      name: f.name.trim(),
      price: f.price !== '' ? Number(f.price) : null,
      description: f.description.trim() || null
    };
    state.busy = true; state.error = ''; render();
    var req;
    if (state.menuEdit) {
      req = sb.from('menu_items').update(payload).eq('id', state.menuEdit);
    } else {
      payload.id = 'm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
      req = sb.from('menu_items').insert(payload);
    }
    req.then(function (r) {
      state.busy = false;
      if (r.error) { state.error = 'الحفظ فشل: ' + r.error.message; render(); return; }
      state.flash = state.menuEdit ? 'تم تعديل الصنف' : 'تم إضافة الصنف';
      state.menuEdit = null;
      state.menuForm = { section: '', name: '', price: '', description: '' };
      return loadAll().then(render);
    });
  }

  function editMenuItem(id) {
    var m = state.menu.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    state.menuEdit = id;
    state.menuForm = { section: m.section || '', name: m.name || '', price: m.price != null ? String(m.price) : '', description: m.description || '' };
    state.screen = 'menu';
    render();
  }

  function deleteMenuItem(id) {
    var m = state.menu.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    if (!window.confirm('تحذف «' + m.name + '» من المنيو؟')) return;
    sb.from('menu_items').delete().eq('id', id).then(function () { return loadAll().then(render); });
  }

  function viewStaff() {
    var rows = state.staff.map(function (s) {
      return '<div class="hm-row">' +
        '<div class="hm-row-main">' +
          '<span class="hm-item-name">' + esc(s.name) + '</span>' +
          '<span class="hm-chip ' + (s.active !== false ? 'hm-chip-ok' : 'hm-chip-info') + '">' + (s.active !== false ? 'شغال' : 'موقوف') + '</span>' +
        '</div>' +
        '<div class="hm-row-main">' +
          (s.phone ? '<a class="hm-muted hm-small" href="tel:' + esc(s.phone) + '">📞 ' + esc(s.phone) + '</a>' : '<span class="hm-muted hm-small">بدون رقم</span>') +
        '</div>' +
        '<div class="hm-item-actions">' +
          '<button class="hm-btn-soft" data-act="staff-edit" data-id="' + esc(s.id) + '">تعديل</button>' +
          '<button class="hm-btn-ghost" data-act="staff-toggle" data-id="' + esc(s.id) + '">' + (s.active !== false ? 'إيقاف' : 'تشغيل') + '</button>' +
          '<button class="hm-btn-ghost" data-act="staff-del" data-id="' + esc(s.id) + '">حذف</button>' +
        '</div>' +
      '</div>';
    }).join('');

    return '<div class="hm-card">' +
      '<div class="hm-card-title">موظفين الحجز</div>' +
      '<p class="hm-muted hm-small">اللي بياخدوا الحجوزات على التليفون وعلى الترابيزات.</p>' +
      '<div class="hm-form">' +
        '<input class="hm-input" id="s-name" placeholder="اسم الموظف" value="' + esc(state.staffForm.name) + '" />' +
        '<input class="hm-input" id="s-phone" placeholder="رقم الموبايل (اختياري)" inputmode="tel" value="' + esc(state.staffForm.phone) + '" />' +
        '<button class="hm-btn-primary hm-btn-inline" data-act="staff-save"' + (state.busy ? ' disabled' : '') + '>' + (state.staffEdit ? 'حفظ التعديل' : 'إضافة موظف') + '</button>' +
        (state.staffEdit ? '<button class="hm-btn-ghost" data-act="staff-cancel">إلغاء</button>' : '') +
      '</div>' +
      (rows || '<p class="hm-muted hm-small" style="margin-top:12px">مفيش موظفين لسه.</p>') +
      '</div>';
  }

  function viewList() {
    var q = state.search.trim();
    var list = state.bookings.slice().sort(function (a, b) { return minutesOf(a.time) - minutesOf(b.time); });
    if (q) {
      list = list.filter(function (b) {
        return (b.customer || '').indexOf(q) >= 0 || (b.phone || '').indexOf(q) >= 0 || tableName(b.table_id).indexOf(q) >= 0;
      });
    }

    var rows = list.map(function (b) {
      var st = STATUS[b.status] || STATUS.booked;
      return '<div class="hm-row">' +
        '<div class="hm-row-main">' +
          '<span class="hm-date-badge">' + esc(fmtTime(b.time)) + '</span>' +
          '<span class="hm-item-name">ترابيزة ' + esc(tableName(b.table_id)) + '</span>' +
          '<span class="hm-chip ' + st.cls + '">' + st.label + '</span>' +
        '</div>' +
        '<div class="hm-row-main">' +
          '<span>' + esc(b.customer || 'عميل') + (b.people ? ' — ' + esc(b.people) + ' فرد' : '') + '</span>' +
          (b.phone ? '<a class="hm-muted hm-small" href="tel:' + esc(b.phone) + '">📞 ' + esc(b.phone) + '</a>' : '') +
          '<span class="hm-muted hm-small">' + (b.deposit ? 'عربون مدفوع' + (b.deposit_amount ? ' (' + esc(b.deposit_amount) + ' ج)' : '') : 'بدون عربون') + '</span>' +
          (b.taken_by ? '<span class="hm-muted hm-small">👤 ' + esc(b.taken_by) + '</span>' : '') +
        '</div>' +
        '<div class="hm-item-actions">' +
          (b.status === 'booked' ? '<button class="hm-btn-soft" data-act="status" data-id="' + esc(b.id) + '" data-status="seated">وصل</button>' : '') +
          (b.status === 'seated' ? '<button class="hm-btn-soft" data-act="status" data-id="' + esc(b.id) + '" data-status="done">خلص</button>' : '') +
          (OPEN_STATUS[b.status] ? '<button class="hm-btn-ghost" data-act="edit" data-id="' + esc(b.id) + '">تعديل</button>' +
            '<button class="hm-btn-ghost" data-act="cancel" data-id="' + esc(b.id) + '">إلغاء</button>' : '') +
          '<button class="hm-btn-ghost" data-act="del" data-id="' + esc(b.id) + '">حذف</button>' +
        '</div>' +
      '</div>';
    }).join('');

    return '<div class="hm-card">' +
      '<div class="hm-card-title">حجوزات ' + esc(fmtDate(state.date)) + '</div>' +
      '<div class="hm-searchbox"><input class="hm-searchbox-input" id="q" placeholder="دوّر باسم العميل أو الموبايل أو الترابيزة" value="' + esc(state.search) + '" /></div>' +
      (rows || '<p class="hm-muted hm-small" style="margin-top:12px">مفيش حجوزات في اليوم ده.</p>') +
      '</div>';
  }

  /* ---------- form binding ---------- */
  function bindForm() {
    var day = document.getElementById('day');
    if (day) day.addEventListener('change', function () {
      state.date = day.value || todayISO();
      loadAll().then(render);
    });

    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () {
      state.search = q.value;
      var box = q.parentNode.parentNode;
      render();
      var nq = document.getElementById('q');
      if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
    });

    var f = state.form;
    function on(id, key, transform) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', function () { f[key] = transform ? transform(el.value) : el.value; });
      el.addEventListener('change', function () { f[key] = transform ? transform(el.value) : el.value; });
    }
    var sName = document.getElementById('s-name');
    if (sName) sName.addEventListener('input', function () { state.staffForm.name = sName.value; });
    var sPhone = document.getElementById('s-phone');
    if (sPhone) sPhone.addEventListener('input', function () { state.staffForm.phone = sPhone.value; });
    var mSec = document.getElementById('m-section');
    if (mSec) mSec.addEventListener('input', function () { state.menuForm.section = mSec.value; });
    var mName = document.getElementById('m-name');
    if (mName) mName.addEventListener('input', function () { state.menuForm.name = mName.value; });
    var mPrice = document.getElementById('m-price');
    if (mPrice) mPrice.addEventListener('input', function () { state.menuForm.price = mPrice.value; });
    var mDesc = document.getElementById('m-desc');
    if (mDesc) mDesc.addEventListener('input', function () { state.menuForm.description = mDesc.value; });

    on('f-table', 'table_id');
    on('f-customer', 'customer');
    on('f-phone', 'phone');
    on('f-date', 'date');
    on('f-time', 'time');
    on('f-people', 'people');
    on('f-amount', 'amount');
    on('f-note', 'note');
    on('f-taken', 'taken_by');

    var dep = document.getElementById('f-deposit');
    if (dep) dep.addEventListener('change', function () {
      f.deposit = dep.value;
      var amt = document.getElementById('f-amount');
      if (amt) amt.style.display = dep.value === 'yes' ? '' : 'none';
    });
  }

  /* ---------- booking staff ---------- */
  function saveStaff() {
    var f = state.staffForm;
    if (!f.name || !f.name.trim()) { state.error = 'اكتب اسم الموظف'; render(); return; }
    state.busy = true; state.error = ''; render();
    var payload = { name: f.name.trim(), phone: f.phone.trim() || null };
    var req;
    if (state.staffEdit) {
      req = sb.from('hall_staff').update(payload).eq('id', state.staffEdit);
    } else {
      payload.id = 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
      payload.active = true;
      req = sb.from('hall_staff').insert(payload);
    }
    req.then(function (r) {
      state.busy = false;
      if (r.error) { state.error = 'الحفظ فشل: ' + r.error.message; render(); return; }
      state.flash = state.staffEdit ? 'تم تعديل الموظف' : 'تم إضافة الموظف';
      state.staffEdit = null;
      state.staffForm = { name: '', phone: '' };
      return loadAll().then(render);
    });
  }

  function editStaff(id) {
    var s = state.staff.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    state.staffEdit = id;
    state.staffForm = { name: s.name || '', phone: s.phone || '' };
    state.screen = 'staff';
    render();
  }

  function toggleStaff(id) {
    var s = state.staff.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    sb.from('hall_staff').update({ active: s.active === false }).eq('id', id).then(function () { return loadAll().then(render); });
  }

  function deleteStaff(id) {
    var s = state.staff.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    if (!window.confirm('تحذف ' + s.name + ' من موظفين الحجز؟')) return;
    sb.from('hall_staff').delete().eq('id', id).then(function () { return loadAll().then(render); });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    var id = el.getAttribute('data-id');

    if (act === 'login') {
      var code = document.getElementById('code');
      login(code ? code.value : '');
    } else if (act === 'logout') {
      logout();
    } else if (act === 'theme') {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('te-theme', state.theme);
      render();
    } else if (act === 'screen') {
      state.screen = el.getAttribute('data-screen') || 'main';
      state.error = ''; state.flash = '';
      render();
    } else if (act === 'staff-save') {
      saveStaff();
    } else if (act === 'menu-save') {
      saveMenu();
    } else if (act === 'menu-edit') {
      editMenuItem(id);
    } else if (act === 'menu-del') {
      deleteMenuItem(id);
    } else if (act === 'menu-cancel') {
      state.menuEdit = null;
      state.menuForm = { section: '', name: '', price: '', description: '' };
      render();
    } else if (act === 'staff-edit') {
      editStaff(id);
    } else if (act === 'staff-toggle') {
      toggleStaff(id);
    } else if (act === 'staff-del') {
      deleteStaff(id);
    } else if (act === 'staff-cancel') {
      state.staffEdit = null;
      state.staffForm = { name: '', phone: '' };
      render();
    } else if (act === 'today') {
      state.date = todayISO();
      state.form.date = state.date;
      loadAll().then(render);
    } else if (act === 'save') {
      saveBooking();
    } else if (act === 'cancel-edit') {
      state.editing = null;
      resetForm();
      render();
    } else if (act === 'pick-table') {
      state.form.table_id = id;
      state.form.date = state.date;
      render();
      var card = document.getElementById('booking-card');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (act === 'edit') {
      editBooking(id);
    } else if (act === 'status') {
      setStatus(id, el.getAttribute('data-status'));
    } else if (act === 'cancel') {
      setStatus(id, 'cancelled');
    } else if (act === 'del') {
      removeBooking(id);
    } else if (act === 'add-table') {
      addTable();
    } else if (act === 'manage') {
      state.manage = !state.manage;
      render();
    } else if (act === 'rename-table') {
      renameTable(id);
    } else if (act === 'del-table') {
      deleteTable(id);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'code') {
      login(e.target.value);
    }
  });

  resetForm();
  state.form.date = state.date;
  start();
  setInterval(tickTimers, 1000);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
