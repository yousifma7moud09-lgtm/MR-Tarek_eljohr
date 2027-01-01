/* ع الفحم — حجز الترابيزات (reservations only) */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://xgxxgfdklaemntqzatfo.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_T8wAbIbya4lWB89QqAddrA_WP0X9xhf';
  var LOGIN_EMAIL = 'yousifma7moud09+tarekhall@gmail.com';

  var TOKEN_KEY = 'te-staff-token';
  var _sb = null;
  function token() { return localStorage.getItem(TOKEN_KEY) || ''; }
  function sbClient() {
    if (!_sb) {
      _sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'x-staff-token': token() } }
      });
    }
    return _sb;
  }
  var sb = {
    from: function (t) { return sbClient().from(t); },
    rpc: function (fn, args) { return sbClient().rpc(fn, args); },
    channel: function (n) { return sbClient().channel(n); }
  };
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
    me: null,
    needSetup: false,
    authForm: { mobile: '', password: '' },
    setupForm: { name: '', mobile: '', password: '' },
    pwForm: { old: '', next: '' },
    screen: 'main',
    staff: [],
    staffEdit: null,
    staffForm: { name: '', mobile: '', password: '', role: 'employee' },
    menu: [],
    menuEdit: null,
    menuSec: '',
    mpSec: '',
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
  function menuParts(m) {
    var name = String((m && m.name) || '');
    var size = '';
    var i = name.indexOf(' — ');
    if (i > 0) { size = name.slice(i + 3).trim(); name = name.slice(0, i).trim(); }
    else {
      var mm = name.match(/^(.*) \(([^()]+)\)$/);
      if (mm) { name = mm[1].trim(); size = mm[2].trim(); }
    }
    return { base: name, size: size };
  }

  var SECTIONS = ['برجر لحمة', 'سماش برجر', 'برجر فراخ', 'ساندوتشات كبيرة', 'وجبات ميكس', 'وجبات برجر', 'مقبلات', 'هوت دوج', 'وجبات دايت', 'ريزو', 'مكرونة', 'وجبات أطفال', 'مشروبات'];
  var SECTION_NOTES = {
    'وجبات ميكس': 'جميع الوجبات تقدم مع بطاطس وكولو سلو - الأرز البسمتي أو المكسيكي أو مكرونة ريد صوص أو وايت صوص',
    'وجبات برجر': 'جميع الوجبات تقدم مع بطاطس وكولو سلو - الأرز البسمتي أو المكسيكي أو مكرونة ريد صوص أو وايت صوص'
  };

  function sectionOrder(names) {
    function idx(n) { var i = SECTIONS.indexOf(n); return i < 0 ? 900 : i; }
    return (names || []).slice().sort(function (a, b) {
      var d = idx(a) - idx(b);
      if (d) return d;
      return a < b ? -1 : a > b ? 1 : 0;
    });
  }

  function sectionOptions(sel) {
    var list = SECTIONS.slice();
    if (sel && list.indexOf(sel) < 0) list.push(sel);
    return list.map(function (x) {
      return '<option value="' + esc(x) + '"' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>';
    }).join('');
  }

  function menuGroups(list) {
    var out = [], byBase = {};
    (list || []).forEach(function (m) {
      var p = menuParts(m);
      var k = p.base;
      if (!byBase[k]) { byBase[k] = { base: p.base, list: [] }; out.push(byBase[k]); }
      byBase[k].list.push({ m: m, size: p.size });
    });
    return out;
  }

  function itemsLine(b) {
    var it = (b && b.items ? b.items : []).filter(function (i) { return i && i.qty; });
    if (!it.length) return '';
    var sum = 0, hasPrice = true;
    it.forEach(function (i) { if (i.price == null) hasPrice = false; else sum += Number(i.price) * i.qty; });
    return '<p class="hm-muted hm-small">🧾 ' + it.map(function (i) { return esc(i.name) + ' ×' + i.qty; }).join(' · ') +
      ' — ' + (hasPrice ? sum + ' ج' : sum + ' ج + أصناف من غير سعر') + '</p>';
  }

  function itemsTotalHtml(items) {
    var sum = 0, hasPrice = true, count = 0;
    (items || []).forEach(function (i) {
      if (!i.qty) return;
      count += i.qty;
      if (i.price == null) hasPrice = false; else sum += Number(i.price) * i.qty;
    });
    if (!count) return 'مفيش أصناف مختارة';
    return 'إجمالي الأصناف: ' + sum + ' ج' + (hasPrice ? '' : ' (فيه أصناف من غير سعر)');
  }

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
      isManager() ? sb.from('menu_items').select('*').order('sort', { ascending: true }) : Promise.resolve({ data: [] })
    ]).then(function (res) {
      if (res[0].error) throw res[0].error;
      if (res[1].error) throw res[1].error;
      state.tables = (res[0].data || []).slice().sort(byName);
      state.bookings = res[1].data || [];
      state.menu = (res[2] && res[2].data) || [];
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
  function isManager() { return !!(state.me && state.me.role === 'manager'); }

  function start() {
    if (!token()) { checkSetup(); return; }
    sb.rpc('staff_me').then(function (r) {
      var d = r.data;
      if (r.error || !d || !d.ok) {
        localStorage.removeItem(TOKEN_KEY);
        _sb = null;
        checkSetup();
        return;
      }
      state.me = d;
      afterLogin();
    }).catch(function () { state.error = 'مشكلة في الاتصال'; render(); });
  }

  function checkSetup() {
    sb.rpc('staff_count').then(function (r) {
      state.needSetup = !r.error && Number(r.data) === 0;
      render();
    }).catch(function () { render(); });
  }

  function afterLogin() {
    if (!isManager() && (state.screen === 'staff' || state.screen === 'menu')) state.screen = 'main';
    loadAll().then(function () {
      seedMenuIfEmpty();
      render();
      startPolling();
      subscribeLive();
      if (isManager()) loadStaff();
    });
  }

  function seedMenuIfEmpty() {
    if (!isManager() || state.menu.length) return;
    if (localStorage.getItem('te-menu-seeded') === '1') return;
    if (!window.TE_SEED_MENU || !window.TE_SEED_MENU.length) return;
    localStorage.setItem('te-menu-seeded', '1');
    var rows = window.TE_SEED_MENU.map(function (m, k) {
      return {
        id: 'm-' + String(k + 1).padStart(3, '0'),
        section: m.section, name: m.name, description: m.description || null,
        price: m.price, sort: k + 1, active: true
      };
    });
    sb.from('menu_items').insert(rows).then(function () { return loadAll(); }).then(render);
  }

  function loadStaff() {
    sb.rpc('staff_list').then(function (r) {
      if (r.data && r.data.ok) { state.staff = r.data.staff || []; render(); }
    });
  }

  function login() {
    var f = state.authForm;
    if (!f.mobile.trim() || !f.password) { state.error = 'اكتب رقم الموبايل والباسورد'; render(); return; }
    state.busy = true; state.error = ''; render();
    sb.rpc('staff_login', { p_mobile: f.mobile.trim(), p_password: f.password }).then(function (r) {
      state.busy = false;
      var d = r.data;
      if (r.error || !d || !d.ok) { state.error = 'رقم الموبايل أو الباسورد غلط'; render(); return; }
      localStorage.setItem(TOKEN_KEY, d.token);
      _sb = null;
      state.me = d;
      state.authForm = { mobile: '', password: '' };
      afterLogin();
    }).catch(function () { state.busy = false; state.error = 'مشكلة في الاتصال'; render(); });
  }

  function setupManager() {
    var f = state.setupForm;
    if (!f.name.trim() || !f.mobile.trim() || f.password.length < 6) {
      state.error = 'اكتب الاسم والموبايل وباسورد ٦ حروف على الأقل';
      render(); return;
    }
    state.busy = true; state.error = ''; render();
    sb.rpc('staff_bootstrap', { p_name: f.name.trim(), p_mobile: f.mobile.trim(), p_password: f.password }).then(function (r) {
      state.busy = false;
      var d = r.data;
      if (r.error || !d || !d.ok) { state.error = (d && d.error) || 'مش قادر ينشئ الحساب'; render(); return; }
      localStorage.setItem(TOKEN_KEY, d.token);
      _sb = null;
      state.me = d;
      state.needSetup = false;
      afterLogin();
    }).catch(function () { state.busy = false; state.error = 'مشكلة في الاتصال'; render(); });
  }

  function logout() {
    sb.rpc('staff_logout').then(function () {}).catch(function () {});
    localStorage.removeItem(TOKEN_KEY);
    _sb = null;
    state.me = null;
    state.session = null;
    state.tables = [];
    state.bookings = [];
    state.staff = [];
    state.menu = [];
    state.screen = 'main';
    checkSetup();
  }

  function changePassword() {
    var f = state.pwForm;
    if (!f.old || f.next.length < 6) { state.error = 'اكتب الباسورد القديم والجديد (٦ حروف على الأقل)'; render(); return; }
    sb.rpc('staff_change_password', { p_old: f.old, p_new: f.next }).then(function (r) {
      var d = r.data;
      if (r.error || !d || !d.ok) { state.error = (d && d.error) || 'مش قادر يغير الباسورد'; render(); return; }
      state.pwForm = { old: '', next: '' };
      state.flash = 'تم تغيير الباسورد';
      state.screen = 'main';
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
      taken_by: (state.editing && f.taken_by) ? f.taken_by : ((state.me && state.me.name) || null),
      items: (f.items || []).filter(function (i) { return i && i.qty > 0; })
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
      taken_by: b.taken_by || '',
      items: (b.items || []).filter(function (i) { return i && i.qty; })
    };
    state.screen = 'main';
    state.error = '';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetForm() {
    state.form = { table_id: '', customer: '', phone: '', date: state.date, time: '', people: '', deposit: 'no', amount: '', note: '', taken_by: '', items: [] };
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
    if (!state.me) { $app.innerHTML = viewAuth(); bindForm(); return; }
    $app.innerHTML = viewApp();
    bindForm();
  }

  function viewAuth() {
    var head = '<img class="hm-logo" src="./icon-192.png" alt="ع الفحم" />' +
      '<div class="hm-brand-name" style="text-align:center">ع الفحم</div>' +
      '<h1>حجز الترابيزات</h1>';
    var err = state.error ? '<p class="hm-error">' + esc(state.error) + '</p>' : '';

    if (state.needSetup) {
      var s = state.setupForm;
      return '<div class="hm-center"><div class="hm-auth-card">' + head +
        '<p class="hm-muted">أول مرة — اعمل حساب المدير (اسم، موبايل، باسورد).</p>' +
        '<input class="hm-input" id="u-name" placeholder="اسم المدير" value="' + esc(s.name) + '" />' +
        '<input class="hm-input" id="u-mobile" inputmode="tel" placeholder="رقم الموبايل" value="' + esc(s.mobile) + '" />' +
        '<input class="hm-input" id="u-pass" type="password" placeholder="باسورد (٦ حروف على الأقل)" />' +
        '<button class="hm-btn-primary" data-act="setup"' + (state.busy ? ' disabled' : '') + '>' + (state.busy ? '...' : 'إنشاء حساب المدير') + '</button>' +
        err + '</div></div>';
    }

    var f = state.authForm;
    return '<div class="hm-center"><div class="hm-auth-card">' + head +
      '<p class="hm-muted">دخول بالموبايل والباسورد</p>' +
      '<input class="hm-input" id="u-mobile" inputmode="tel" placeholder="رقم الموبايل" value="' + esc(f.mobile) + '" />' +
      '<input class="hm-input" id="u-pass" type="password" placeholder="الباسورد" />' +
      '<button class="hm-btn-primary" data-act="login"' + (state.busy ? ' disabled' : '') + '>' + (state.busy ? '...' : 'دخول') + '</button>' +
      err + '</div></div>';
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
          '<span class="hm-chip hm-chip-role">' + esc(state.me.name) + ' • ' + (isManager() ? 'مدير' : 'موظف') + '</span>' +
          '<span class="hm-chip hm-chip-role">' + open.length + ' حجز</span>' +
          (state.screen === 'main'
            ? (isManager() ? '<button class="hm-btn-soft" data-act="screen" data-screen="menu">المنيو</button>' +
              '<button class="hm-btn-soft" data-act="screen" data-screen="staff">الفريق</button>' : '')
            : '<button class="hm-btn-soft" data-act="screen" data-screen="main">رجوع للحجز</button>') +
          '<button class="hm-icon-btn" data-act="screen" data-screen="account" title="حسابي">👤</button>' +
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

      (state.screen === 'staff' ? viewStaff() : (state.screen === 'menu' ? viewMenu() : (state.screen === 'account' ? viewAccount() : (viewTables() + viewList())))) +
      '</div>';
  }

  function viewForm() {
    var f = state.form;
    var items = f.items || [];
    var menuHtml = '';
    if (state.menu.length) {
      var secMap = {};
      state.menu.forEach(function (m) {
        var sk = m.section || 'من غير قسم';
        if (!secMap[sk]) secMap[sk] = [];
        secMap[sk].push(m);
      });
      var secNames = sectionOrder(Object.keys(secMap));
      if (secNames.indexOf(state.mpSec) < 0) state.mpSec = secNames[0] || 'all';
      var mpTabs = '<div class="hm-sec-tabs hm-mp-tabs">' +
        secNames.map(function (sk) {
          return '<button type="button" class="hm-sec' + (state.mpSec === sk ? ' hm-sec-on' : '') +
            '" data-act="mp-sec" data-sec="' + esc(sk) + '">' + esc(sk) +
            ' <span class="hm-sec-n">' + menuGroups(secMap[sk]).length + '</span></button>';
        }).join('') + '</div>';
      var mpRows = menuGroups(secMap[state.mpSec] || []).map(function (g) {
        var gdesc = (g.list[0] && g.list[0].m && g.list[0].m.description) || '';
        var boxes = g.list.map(function (x) {
          var cur = 0;
          items.forEach(function (i) { if (i.id === x.m.id) cur = i.qty; });
          return '<label class="hm-mp-sz">' +
            '<span class="hm-mp-szlab">' + (x.size ? esc(x.size) : 'الكمية') + '</span>' +
            '<input type="number" min="0" inputmode="numeric" class="hm-input hm-mp-q" data-menu="' + esc(x.m.id) + '" value="' + (cur || '') + '" placeholder="0" />' +
            '<span class="hm-mp-price">' + (x.m.price != null ? esc(x.m.price) + ' ج' : 'السعر لسه') + '</span>' +
            '</label>';
        }).join('');
        return '<div class="hm-mp-row">' +
          '<span class="hm-mp-name">' + esc(g.base) +
            (gdesc ? '<span class="hm-mp-desc">' + esc(gdesc) + '</span>' : '') + '</span>' +
          '<div class="hm-mp-sizes">' + boxes + '</div>' +
          '</div>';
      }).join('');
      menuHtml = '<div class="hm-mp">' +
        '<div class="hm-mp-head">أصناف من المنيو <span class="hm-muted hm-small">(اختار القسم واكتب الكمية)</span></div>' +
        mpTabs +
        mpRows +
        '<div class="hm-mp-total" id="mp-total">' + itemsTotalHtml(items) + '</div>' +
        '</div>';
    }
    var staffSelect = '<p class="hm-muted hm-small">الحجز بيتسجل باسم: <b>' + esc((state.me && state.me.name) || '—') + '</b></p>';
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
          menuHtml +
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
            itemsLine(b) +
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
    var order = [];
    state.menu.forEach(function (m) {
      var k = m.section || 'من غير قسم';
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(m);
    });
    order = sectionOrder(order);
    if (state.menuSec !== 'all' && !groups[state.menuSec]) state.menuSec = order[0] || 'all';
    var grouped = {}, totalItems = 0;
    order.forEach(function (sec) { grouped[sec] = menuGroups(groups[sec]); totalItems += grouped[sec].length; });
    var tabs = '<div class="hm-sec-tabs">' +
      '<button class="hm-sec' + (state.menuSec === 'all' ? ' hm-sec-on' : '') + '" data-act="menu-sec" data-sec="all">الكل <span class="hm-sec-n">' + totalItems + '</span></button>' +
      order.map(function (sec) {
        return '<button class="hm-sec' + (state.menuSec === sec ? ' hm-sec-on' : '') + '" data-act="menu-sec" data-sec="' + esc(sec) + '">' +
          esc(sec) + ' <span class="hm-sec-n">' + grouped[sec].length + '</span></button>';
      }).join('') +
      '</div>';
    var shown = state.menuSec === 'all' ? order : [state.menuSec];
    var body = shown.map(function (sec) {
      var rows = grouped[sec].map(function (g) {
        var desc = (g.list[0].m.description || '');
        var sizes = g.list.map(function (x) {
          return '<div class="hm-size-row">' +
            (x.size ? '<span class="hm-size-tag">' + esc(x.size) + '</span>' : '<span class="hm-size-tag hm-size-none">سعر واحد</span>') +
            (x.m.price != null ? '<span class="hm-chip hm-chip-ok">' + esc(x.m.price) + ' ج</span>' : '<span class="hm-chip hm-chip-warn">السعر لسه</span>') +
            '<span class="hm-item-actions">' +
              '<button class="hm-btn-soft" data-act="menu-edit" data-id="' + esc(x.m.id) + '">تعديل</button>' +
              '<button class="hm-btn-ghost" data-act="menu-del" data-id="' + esc(x.m.id) + '">حذف</button>' +
            '</span>' +
          '</div>';
        }).join('');
        return '<div class="hm-item hm-menu-item">' +
          '<div class="hm-item-head">' +
            '<span class="hm-item-name">' + esc(g.base) + '</span>' +
            (g.list.length > 1 ? '<span class="hm-chip">' + g.list.length + ' مقاسات</span>' : '') +
          '</div>' +
          (desc ? '<p class="hm-muted hm-small">' + esc(desc) + '</p>' : '') +
          '<div class="hm-sizes">' + sizes + '</div>' +
        '</div>';
      }).join('');
      return '<div class="hm-card" style="margin-top:12px"><div class="hm-card-title">' + esc(sec) +
        ' <span class="hm-sec-count">' + grouped[sec].length + ' صنف</span></div>' +
        (SECTION_NOTES[sec] ? '<p class="hm-muted hm-small hm-sec-note">' + esc(SECTION_NOTES[sec]) + '</p>' : '') +
        '<div class="hm-grid hm-menu-grid">' + rows + '</div></div>';
    }).join('');

    var f = state.menuForm;
    var missing = state.menu.filter(function (m) { return m.price == null; }).length;

    return '<div class="hm-card">' +
      '<div class="hm-card-title">منيو ع الفحم</div>' +
      tabs +
      (missing ? '<p class="hm-muted hm-small">في ' + missing + ' صنف من غير سعر — اضغط «تعديل» جنب الصنف وتكتب السعر.</p>' : '') +
      '<div class="hm-form">' +
        '<select class="hm-input" id="m-section">' + sectionOptions(f.section || (state.menuSec !== 'all' ? state.menuSec : SECTIONS[0])) + '</select>' +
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
    var selEl = document.getElementById('m-section');
    if (selEl && selEl.value) f.section = selEl.value;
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
    if (!isManager()) return '<p class="hm-muted hm-small">الصفحة دي للمدير بس.</p>';
    var rows = state.staff.map(function (s) {
      var isMe = state.me && s.id === state.me.id;
      return '<div class="hm-row">' +
        '<div class="hm-row-main">' +
          '<span class="hm-item-name">' + esc(s.name) + (isMe ? ' (أنت)' : '') + '</span>' +
          '<span class="hm-chip ' + (s.role === 'manager' ? 'hm-chip-info' : 'hm-chip-role') + '">' + (s.role === 'manager' ? 'مدير' : 'موظف') + '</span>' +
          '<span class="hm-chip ' + (s.active !== false ? 'hm-chip-ok' : 'hm-chip-bad') + '">' + (s.active !== false ? 'شغال' : 'موقوف') + '</span>' +
        '</div>' +
        '<div class="hm-row-main">' +
          '<a class="hm-muted hm-small" href="tel:' + esc(s.mobile) + '">📞 ' + esc(s.mobile) + '</a>' +
        '</div>' +
        '<div class="hm-item-actions">' +
          '<button class="hm-btn-soft" data-act="staff-edit" data-id="' + esc(s.id) + '">تعديل</button>' +
          (!isMe ? '<button class="hm-btn-ghost" data-act="staff-toggle" data-id="' + esc(s.id) + '">' + (s.active !== false ? 'إيقاف' : 'تشغيل') + '</button>' +
            '<button class="hm-btn-ghost" data-act="staff-del" data-id="' + esc(s.id) + '">حذف</button>' : '') +
        '</div>' +
      '</div>';
    }).join('');

    var f = state.staffForm;
    return '<div class="hm-card">' +
      '<div class="hm-card-title">الفريق</div>' +
      '<p class="hm-muted hm-small">المدير بيضيف الموظفين، وكل واحد بيدخل برقمه وباسورده.</p>' +
      '<div class="hm-form">' +
        '<input class="hm-input" id="s-name" placeholder="الاسم" value="' + esc(f.name) + '" />' +
        '<input class="hm-input" id="s-mobile" inputmode="tel" placeholder="رقم الموبايل" value="' + esc(f.mobile) + '" />' +
        '<input class="hm-input" id="s-pass" type="password" placeholder="' + (state.staffEdit ? 'باسورد جديد (اختياري)' : 'الباسورد') + '" />' +
        '<select class="hm-input" id="s-role">' +
          '<option value="employee"' + (f.role !== 'manager' ? ' selected' : '') + '>موظف</option>' +
          '<option value="manager"' + (f.role === 'manager' ? ' selected' : '') + '>مدير</option>' +
        '</select>' +
        '<button class="hm-btn-primary hm-btn-inline" data-act="staff-save"' + (state.busy ? ' disabled' : '') + '>' + (state.staffEdit ? 'حفظ التعديل' : 'إضافة') + '</button>' +
        (state.staffEdit ? '<button class="hm-btn-ghost" data-act="staff-cancel">إلغاء</button>' : '') +
      '</div>' +
      (rows || '<p class="hm-muted hm-small" style="margin-top:12px">مفيش حد غيرك لسه.</p>') +
      '</div>';
  }

  function viewAccount() {
    var f = state.pwForm;
    return '<div class="hm-card">' +
      '<div class="hm-card-title">حسابي</div>' +
      '<p class="hm-muted hm-small">' + esc(state.me.name) + ' — ' + esc(state.me.mobile) + ' — ' + (isManager() ? 'مدير' : 'موظف') + '</p>' +
      '<div class="hm-form">' +
        '<input class="hm-input" id="p-old" type="password" placeholder="الباسورد الحالي" />' +
        '<input class="hm-input" id="p-new" type="password" placeholder="الباسورد الجديد (٦ حروف على الأقل)" />' +
        '<button class="hm-btn-primary hm-btn-inline" data-act="pw-save">تغيير الباسورد</button>' +
      '</div>' +
      '<div class="hm-form"><button class="hm-btn-ghost" data-act="logout">خروج من الحساب</button></div>' +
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
          itemsLine(b) +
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
    var sMobile = document.getElementById('s-mobile');
    if (sMobile) sMobile.addEventListener('input', function () { state.staffForm.mobile = sMobile.value; });
    var sPass = document.getElementById('s-pass');
    if (sPass) sPass.addEventListener('input', function () { state.staffForm.password = sPass.value; });
    var sRole = document.getElementById('s-role');
    if (sRole) sRole.addEventListener('change', function () { state.staffForm.role = sRole.value; });
    var uMobile = document.getElementById('u-mobile');
    if (uMobile) uMobile.addEventListener('input', function () { state.authForm.mobile = uMobile.value; state.setupForm.mobile = uMobile.value; });
    var uName = document.getElementById('u-name');
    if (uName) uName.addEventListener('input', function () { state.setupForm.name = uName.value; });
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
    if (!f.name.trim() || !f.mobile.trim()) { state.error = 'الاسم والموبايل مطلوبين'; render(); return; }
    if (!state.staffEdit && f.password.length < 6) { state.error = 'اكتب باسورد ٦ حروف على الأقل'; render(); return; }
    state.busy = true; state.error = ''; render();
    sb.rpc('staff_save', {
      p_id: state.staffEdit || '',
      p_name: f.name.trim(),
      p_mobile: f.mobile.trim(),
      p_password: f.password || '',
      p_role: f.role || 'employee'
    }).then(function (r) {
      state.busy = false;
      var d = r.data;
      if (r.error || !d || !d.ok) { state.error = (d && d.error) || 'الحفظ فشل'; render(); return; }
      state.flash = state.staffEdit ? 'تم تعديل الحساب' : 'تم إضافة الحساب';
      state.staffEdit = null;
      state.staffForm = { name: '', mobile: '', password: '', role: 'employee' };
      loadStaff();
      render();
    });
  }

  function editStaff(id) {
    var s = state.staff.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    state.staffEdit = id;
    state.staffForm = { name: s.name || '', mobile: s.mobile || '', password: '', role: s.role || 'employee' };
    state.screen = 'staff';
    render();
  }

  function toggleStaff(id) {
    var s = state.staff.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    sb.rpc('staff_set_active', { p_id: id, p_active: !(s.active !== false) }).then(function () { loadStaff(); });
  }

  function deleteStaff(id) {
    var s = state.staff.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    if (!window.confirm('تحذف حساب ' + s.name + '؟')) return;
    sb.rpc('staff_delete', { p_id: id }).then(function () { loadStaff(); });
  }

  /* ---------- events ---------- */
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || !el.getAttribute || !el.getAttribute('data-menu')) return;
    var id = el.getAttribute('data-menu');
    var m = state.menu.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    var qty = num(el.value);
    var list = (state.form.items || []).filter(function (i) { return i.id !== id; });
    if (qty > 0) list.push({ id: m.id, name: m.name, price: m.price == null ? null : Number(m.price), qty: qty });
    state.form.items = list;
    var t = document.getElementById('mp-total');
    if (t) t.innerHTML = itemsTotalHtml(list);
  });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    var id = el.getAttribute('data-id');

    if (act === 'login') {
      var m = document.getElementById('u-mobile'), p = document.getElementById('u-pass');
      state.authForm = { mobile: m ? m.value : '', password: p ? p.value : '' };
      login();
    } else if (act === 'setup') {
      var sn = document.getElementById('u-name'), sm = document.getElementById('u-mobile'), sp = document.getElementById('u-pass');
      state.setupForm = { name: sn ? sn.value : '', mobile: sm ? sm.value : '', password: sp ? sp.value : '' };
      setupManager();
    } else if (act === 'pw-save') {
      var po = document.getElementById('p-old'), pn = document.getElementById('p-new');
      state.pwForm = { old: po ? po.value : '', next: pn ? pn.value : '' };
      changePassword();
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
    } else if (act === 'menu-sec') {
      state.menuSec = el.getAttribute('data-sec') || 'all';
      render();
      var tb = document.querySelector('.hm-sec-tabs');
      if (tb) tb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (act === 'mp-sec') {
      state.mpSec = el.getAttribute('data-sec') || '';
      render();
      var mp = document.querySelector('.hm-mp');
      if (mp) mp.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
    if (e.key === 'Enter' && e.target && e.target.id === 'u-pass') {
      var m = document.getElementById('u-mobile'), p = document.getElementById('u-pass');
      if (state.needSetup) {
        var sn = document.getElementById('u-name');
        state.setupForm = { name: sn ? sn.value : '', mobile: m ? m.value : '', password: p ? p.value : '' };
        setupManager();
      } else {
        state.authForm = { mobile: m ? m.value : '', password: p ? p.value : '' };
        login();
      }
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
