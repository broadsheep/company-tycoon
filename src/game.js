/* =========================================================
   COMPANY TYCOON — 1단계 코어 플레이
   4대 공단 대항전 아이소메트릭 픽셀 웹게임
   ---------------------------------------------------------
   · 소속 공단 선택 → 내 마당에서 클릭 이동
   · 액션 4종: 직원 소환 / 칼퇴 댄서 / 붕어빵 트럭 / 판다 테러
   · 다른 공단 마당 방문, 판다 테러 목격
   · 상태는 localStorage 에 저장 (계정·서버 없음)
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- 기본 상수 ---------------- */
  const WORLD_W = 1678;
  const WORLD_H = 937;
  const WALK = { x1: 250, x2: 1480, y1: 590, y2: 880 }; // 마당에서 걸을 수 있는 영역
  const START = { x: 860, y: 790 };
  const STORAGE_KEY = 'company-tycoon:v1';

  const FACTIONS = [
    {
      id: 'nhis', name: '국민건강보험공단', short: '건보', emoji: '🏥',
      color: '#2f7fd0', bg: 'assets/bg-nhis.png', motto: '징수팀의 자존심',
      lines: ['오늘도 민원 폭주다…', '건강보험료 체납 관리 중!', '칼퇴는 가능한 걸까?']
    },
    {
      id: 'nps', name: '국민연금공단', short: '연금', emoji: '🏦',
      color: '#3f9f7f', bg: 'assets/bg-nps.png', motto: '든든한 노후 설계',
      lines: ['연금은 미래의 나에게!', '가입자 상담 대기 중…', '수급자 명단 확인 완료']
    },
    {
      id: 'comwel', name: '근로복지공단', short: '근복', emoji: '🛠️',
      color: '#d08a2e', bg: 'assets/bg-comwel.png', motto: '일하는 사람의 힘',
      lines: ['산재 신청 서류 접수!', '근로자 지원은 우리가!', '오늘도 현장 점검 중']
    },
    {
      id: 'hira', name: '건강보험심사평가원', short: '심평원', emoji: '📋',
      color: '#3f9f9a', bg: 'assets/bg-hira.png', motto: '심사는 공정하게',
      lines: ['청구 건 심사 중…', '평가 등급 산출 완료!', '심사 기준은 공정하게']
    }
  ];
  const BY_ID = {};
  FACTIONS.forEach(function (f) { BY_ID[f.id] = f; });

  const SIZES = { player: 72, man: 60, woman: 58, dancer: 70, puppy: 54, truck: 230, panda: 108 };
  const SPEEDS = { player: 215, man: 58, woman: 62, dancer: 44, puppy: 105 };

  const ACTIONS = {
    hire:   { icon: '👔', label: '직원 소환',   cost: 30 },
    dancer: { icon: '💃', label: '칼퇴 댄서',   cost: 50 },
    truck:  { icon: '🐟', label: '붕어빵 트럭', cost: 80 },
    panda:  { icon: '🐼', label: '판다 테러',   cost: 120 }
  };

  const LINES = {
    man: ['메롱~ 우리는 벌써 퇴근릉~', '야근엔 역시 붕어빵이지…', '오늘 칼퇴 가능할까?', '민원 처리 완료!'],
    woman: ['칼퇴 기원!', '커피 한 잔 마시고 싶당', '5시 59분 대기 중…', '오늘도 화이팅!'],
    dancer: ['칼퇴의 조건, 댄서 고용 완료!', '정시 퇴근 가보자고~', '흥이 오른다! 🎶'],
    puppy: ['멍멍! (퇴근시켜줘)', '붕어빵 꼬리 주세요 🐾', '꼬리 흔들흔들~'],
    truck: ['따끈따끈 팥붕·슈붕 나왔습니다~', '야근러들 모여라!', '오늘도 붕어빵 대박!'],
    panda: ['크크크… 창문 잘 뜯는다', '이 창문 내 거다', '냠냠, 유리 맛 좋아']
  };

  /* ---------------- 상태 ---------------- */
  const DEFAULT_STATE = {
    playerName: '양종석',
    home: null,
    current: null,
    coins: 150,
    gauge: 14,
    windows: 0,
    score: { nhis: 100, nps: 100, comwel: 100, hira: 100 },
    staff: { man: 2, woman: 2, dancer: 0, puppy: 1, truck: false },
    terrors: [],
    log: [],
    seenHelp: false
  };
  let state = load();

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function load() {
    var base = clone(DEFAULT_STATE);
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return base;
      base = Object.assign(base, s);
      base.staff = Object.assign(clone(DEFAULT_STATE.staff), s.staff || {});
      base.score = Object.assign(clone(DEFAULT_STATE.score), s.score || {});
      if (!Array.isArray(base.terrors)) base.terrors = [];
      if (!Array.isArray(base.log)) base.log = [];
      if (base.home && !BY_ID[base.home]) base.home = null;
      if (!base.current || !BY_ID[base.current]) base.current = base.home;
      return base;
    } catch (e) {
      return clone(DEFAULT_STATE);
    }
  }

  var saveTimer = null;
  function save() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () {
      saveTimer = null;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 환경 무시 */ }
    }, 250);
  }

  /* ---------------- DOM ---------------- */
  var cameraEl = document.getElementById('camera');
  var cameraBg = document.getElementById('cameraBg');
  var stageEl = document.getElementById('stage');
  var entitiesEl = document.getElementById('entities');
  var toastRoot = document.getElementById('toastRoot');
  var modalRoot = document.getElementById('modalRoot');
  var tickerEl = document.getElementById('tickerText');
  var gaugeFill = document.getElementById('gaugeFill');
  var gaugePct = document.getElementById('gaugePct');
  var coinEl = document.getElementById('statCoin');
  var winEl = document.getElementById('statWindows');
  var scoreEl = document.getElementById('statScore');
  var homeNameEl = document.getElementById('homeName');
  var navEl = document.getElementById('factionNav');
  var actionBtns = {};

  var fmt = function (n) { return Number(n).toLocaleString('ko-KR'); };

  /* ---------------- 엔티티 ---------------- */
  var entities = [];
  var player = null;
  var markerEl = null;

  function place(e) {
    e.el.style.left = e.x + 'px';
    e.el.style.top = e.y + 'px';
    e.el.style.zIndex = String(Math.round(e.y));
  }

  function createEntity(kind, x, bios, opts) {
    opts = opts || {};
    var el = document.createElement('div');
    el.className = 'entity ' + kind;
    el.dataset.kind = kind;
    el.style.width = (opts.w || SIZES[kind] || 56) + 'px';

    var sprite = document.createElement('div');
    sprite.className = 'sprite';
    var img = document.createElement('img');
    img.src = 'assets/' + (opts.sprite || (kind === 'player' ? 'man' : kind)) + '.png';
    img.alt = '';
    img.draggable = false;
    sprite.appendChild(img);
    el.appendChild(sprite);

    if (opts.name) {
      var tag = document.createElement('div');
      tag.className = 'nametag';
      tag.textContent = opts.name;
      el.appendChild(tag);
    }

    var e = {
      kind: kind,
      el: el,
      img: img,
      w: opts.w || SIZES[kind] || 56,
      x: x,
      y: bios,
      tx: x,
      ty: bios,
      speed: opts.speed || 0,
      wander: !!opts.wander,
      nextWander: 0,
      cooldown: 0,
      fixed: !!opts.fixed,
      sayAt: 0
    };
    place(e);
    entitiesEl.appendChild(el);
    entities.push(e);
    return e;
  }

  function clearEntities() {
    entities.forEach(function (e) { e.el.remove(); });
    entities = [];
    player = null;
    removeMarker();
  }

  function removeMarker() {
    if (markerEl) { markerEl.remove(); markerEl = null; }
  }

  function setMarker(x, y) {
    removeMarker();
    var m = document.createElement('div');
    m.className = 'marker';
    m.style.left = x + 'px';
    m.style.top = y + 'px';
    entitiesEl.appendChild(m);
    markerEl = m;
  }

  function say(e, text, ms) {
    var old = e.el.querySelector('.speech');
    if (old) old.remove();
    var sp = document.createElement('div');
    sp.className = 'speech';
    sp.textContent = text;
    e.el.appendChild(sp);
    setTimeout(function () { sp.remove(); }, ms || 2400);
  }

  function floatAt(x, y, text, cls) {
    var f = document.createElement('div');
    f.className = 'float-pts' + (cls ? ' ' + cls : '');
    f.style.left = x + 'px';
    f.style.top = y + 'px';
    f.textContent = text;
    entitiesEl.appendChild(f);
    setTimeout(function () { f.remove(); }, 950);
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function wanderTarget() {
    return { x: rnd(WALK.x1 + 20, WALK.x2 - 20), y: rnd(WALK.y1 + 20, WALK.y2 - 20) };
  }

  function spawnNpc(kind, opts) {
    opts = opts || {};
    var p = wanderTarget();
    var e = createEntity(kind, p.x, p.y, {
      wander: true,
      speed: opts.speed || SPEEDS[kind] || 56,
      w: opts.w,
      name: opts.name
    });
    if (kind === 'dancer') {
      e.el.classList.add('dancing');
      e.el.classList.remove('walking');
    }
    return e;
  }

  /* ---------------- 현재 마당 그리기 ---------------- */
  function renderYard() {
    clearEntities();
    var fac = BY_ID[state.current] || BY_ID[state.home] || FACTIONS[0];
    stageEl.style.backgroundImage = 'url("' + fac.bg + '")';
    if (cameraBg) cameraBg.style.backgroundImage = 'url("' + fac.bg + '")';

    var isHome = state.current === state.home;

    if (isHome) {
      var st = state.staff;
      var i;
      for (i = 0; i < st.man; i++) spawnNpc('man');
      for (i = 0; i < st.woman; i++) spawnNpc('woman');
      for (i = 0; i < st.dancer; i++) spawnNpc('dancer');
      for (i = 0; i < st.puppy; i++) spawnNpc('puppy');
      if (st.truck) spawnTruck();
    } else {
      // 방문한 공단의 상주 직원
      var n = 2 + Math.min(3, Math.floor((state.score[fac.id] || 0) / 60));
      for (var k = 0; k < n; k++) {
        spawnNpc(k % 2 === 0 ? 'man' : 'woman', { speed: 44 });
      }
    }

    // 판다 테러 목격
    var active = activeTerror(fac.id);
    if (active) spawnPanda();

    // 플레이어
    player = createEntity('player', START.x, START.y, {
      name: '👑 ' + (state.playerName || '나'),
      speed: SPEEDS.player
    });
    player.el.classList.add('player');

    focusCamera(true);
    renderHud();
  }

  function spawnTruck() {
    var t = createEntity('truck', 1390, 806, { fixed: true, speed: 0 });
    t.el.style.zIndex = '806';
    say(t, '따끈따끈 붕어빵!', 2000);
    return t;
  }

  function spawnPanda() {
    var p = createEntity('panda', 1180, 712, { fixed: true, speed: 0, w: SIZES.panda });
    p.el.classList.add('chewing');
    p.sayAt = Date.now() + 1500;
    return p;
  }

  function activeTerror(fid) {
    var now = Date.now();
    for (var i = 0; i < state.terrors.length; i++) {
      var t = state.terrors[i];
      if (t.target === fid && t.end > now) return t;
    }
    return null;
  }

  /* ---------------- 카메라 ---------------- */
  var cam = { x: 0, y: 0, s: 1 };
  var camFreeUntil = 0;

  function computeScale() {
    var vw = cameraEl.clientWidth || 1;
    var vh = cameraEl.clientHeight || 1;
    var contain = Math.min(vw / WORLD_W, vh / WORLD_H);
    if (vw < 820) {
      // 모바일: 캐릭터가 보이도록 조금 확대
      var s = Math.min(vw / 1080, vh / 620);
      return Math.max(s, contain);
    }
    return contain;
  }

  function clampCam() {
    var vw = cameraEl.clientWidth || 1;
    var vh = cameraEl.clientHeight || 1;
    var ww = WORLD_W * cam.s;
    var wh = WORLD_H * cam.s;
    if (ww <= vw) cam.x = (vw - ww) / 2;
    else cam.x = Math.min(0, Math.max(vw - ww, cam.x));
    if (wh <= vh) cam.y = (vh - wh) / 2;
    else cam.y = Math.min(0, Math.max(vh - wh, cam.y));
  }

  function applyCam() {
    stageEl.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.s + ')';
  }

  function focusCamera(center) {
    cam.s = computeScale();
    var vw = cameraEl.clientWidth || 1;
    var vh = cameraEl.clientHeight || 1;
    if (player && center) {
      cam.x = vw / 2 - player.x * cam.s;
      cam.y = vh / 2 - player.y * cam.s;
    }
    clampCam();
    applyCam();
  }

  function updateCamera(dt) {
    var vw = cameraEl.clientWidth || 1;
    var vh = cameraEl.clientHeight || 1;
    var ww = WORLD_W * cam.s;
    var wh = WORLD_H * cam.s;
    var k = 1 - Math.exp(-6 * dt);
    var following = Date.now() > camFreeUntil;
    if (player && following) {
      if (ww > vw) cam.x += (vw / 2 - player.x * cam.s - cam.x) * k;
      if (wh > vh) cam.y += (vh / 2 - player.y * cam.s - cam.y) * k;
    }
    clampCam();
    applyCam();
  }

  /* ---------------- 틱 ---------------- */
  var lastT = 0;
  function frame(now) {
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
    lastT = now;

    for (var i = 0; i < entities.length; i++) {
      var e = entities[i];
      if (e.fixed) {
        if (e.kind === 'panda' && Date.now() > e.sayAt) {
          e.sayAt = Date.now() + rnd(3200, 5200);
          floatAt(e.x + rnd(-14, 14), e.y - 96, '🪟', '');
        }
        continue;
      }
      var dx = e.tx - e.x;
      var dy = e.ty - e.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 1.5) {
        var step = Math.min(dist, e.speed * dt);
        e.x += (dx / dist) * step;
        e.y += (dy / dist) * step;
        if (Math.abs(dx) > 1) {
          e.el.classList.toggle('flip', dx < 0);
        }
        if (e.kind !== 'dancer') e.el.classList.add('walking');
        place(e);
        if (dist <= 2 && e.kind === 'player') {
          e.el.classList.remove('walking');
          removeMarker();
        }
      } else {
        e.el.classList.remove('walking');
        if (e.el === (player && player.el)) removeMarker();
        if (e.wander) {
          var t = Date.now();
          if (!e.nextWander || t > e.nextWander) {
            var nt = wanderTarget();
            e.tx = nt.x;
            e.ty = nt.y;
            e.nextWander = t + rnd(2200, 6000);
          }
        }
      }
    }

    updateCamera(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------------- HUD ---------------- */
  function renderHud() {
    coinEl.textContent = fmt(state.coins);
    winEl.textContent = fmt(state.windows);
    var curScore = state.score[state.current] || 0;
    scoreEl.textContent = fmt(curScore);

    var fac = BY_ID[state.current] || FACTIONS[0];
    homeNameEl.innerHTML = state.home
      ? '<b>' + BY_ID[state.home].short + '</b> 소속 · ' + (state.current === state.home ? '내 마당' : fac.short + ' 방문 중')
      : '소속을 선택하세요';

    var g = Math.max(0, Math.min(100, state.gauge));
    gaugeFill.style.width = g + '%';
    gaugePct.textContent = Math.round(g) + '%';

    renderNav();
    renderActions();
  }

  var navSig = '';
  function renderNav() {
    var now = Date.now();
    var sig = state.current + '|' + state.home + '|' + state.terrors.map(function (t) {
      return t.target + ':' + (t.end > now ? 1 : 0);
    }).join(',');
    if (sig === navSig) return;
    navSig = sig;
    navEl.innerHTML = '';
    FACTIONS.forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fchip' + (state.current === f.id ? ' active' : '');
      b.style.setProperty('--fc', f.color);
      b.dataset.faction = f.id;
      var underTerror = state.terrors.some(function (t) { return t.target === f.id && t.end > now; });
      b.innerHTML =
        '<span class="dot"></span>' +
        '<span>' + f.short + '</span>' +
        (state.home === f.id ? '<span>🏠</span>' : '') +
        (underTerror ? '<span class="fx">🐼</span>' : '');
      b.addEventListener('click', function () { travelTo(f.id); });
      navEl.appendChild(b);
    });
  }

  function renderActions() {
    var st = state.staff;
    Object.keys(ACTIONS).forEach(function (key) {
      var b = actionBtns[key];
      if (!b) return;
      var a = ACTIONS[key];
      var lbl = b.querySelector('.lbl');
      var cost = b.querySelector('.cost');
      var badge = b.querySelector('.badge');
      var price = a.cost;
      b.classList.remove('poor', 'owned');
      if (key === 'truck' && st.truck) {
        lbl.textContent = '붕어빵 팔기';
        cost.textContent = '+15 🪙';
        b.classList.add('owned');
        b.disabled = false;
      } else if (key === 'truck') {
        lbl.textContent = a.label;
        cost.textContent = price + ' 🪙';
        b.classList.toggle('poor', state.coins < price);
        b.disabled = false;
      } else if (key === 'hire') {
        lbl.textContent = '직원 소환';
        cost.textContent = price + ' 🪙';
        b.classList.toggle('poor', state.coins < price);
      } else if (key === 'dancer') {
        lbl.textContent = '칼퇴 댄서';
        cost.textContent = price + ' 🪙';
        b.classList.toggle('poor', state.coins < price);
      } else if (key === 'panda') {
        lbl.textContent = '판다 테러';
        cost.textContent = price + ' 🪙';
        b.classList.toggle('poor', state.coins < price);
      }
      if (badge) {
        if (key === 'dancer') badge.textContent = st.dancer > 0 ? String(st.dancer) : '';
        else if (key === 'hire') badge.textContent = String(st.man + st.woman);
        else if (key === 'panda') {
          var nActive = state.terrors.filter(function (t) { return t.end > Date.now(); }).length;
          badge.textContent = nActive ? String(nActive) : '';
        } else badge.textContent = '';
        badge.style.display = badge.textContent ? 'grid' : 'none';
      }
    });
  }

  /* ---------------- 로그 / 토스트 ---------------- */
  function log(msg, kind) {
    var entry = { t: Date.now(), m: msg, k: kind || 'info' };
    state.log.push(entry);
    if (state.log.length > 80) state.log.shift();
    tickerEl.textContent = msg;
    save();
  }

  function toast(msg, kind, ms) {
    var t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.textContent = msg;
    toastRoot.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 2900);
  }

  function openLog() {
    var body = document.createElement('div');
    body.className = 'log-list';
    var items = state.log.slice().reverse();
    if (!items.length) body.innerHTML = '<div class="log-item">아직 기록이 없습니다.</div>';
    items.forEach(function (it) {
      var d = document.createElement('div');
      d.className = 'log-item ' + (it.k === 'panda' ? 'panda' : it.k === 'coin' ? 'coin' : '');
      var hh = new Date(it.t);
      d.innerHTML = '<time>' + hh.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) + '</time>' + it.m;
      body.appendChild(d);
    });
    showModal({ title: '📜 상황 기록', sub: '마당에서 일어난 일들입니다.', body: body, actions: [{ label: '닫기', primary: true }] });
  }

  /* ---------------- 모달 ---------------- */
  function showModal(opt) {
    var back = document.createElement('div');
    back.className = 'modal-back';
    var modal = document.createElement('div');
    modal.className = 'modal';
    if (opt.title) {
      var h = document.createElement('h2');
      h.textContent = opt.title;
      modal.appendChild(h);
    }
    if (opt.sub) {
      var p = document.createElement('p');
      p.className = 'sub';
      p.textContent = opt.sub;
      modal.appendChild(p);
    }
    if (opt.body) modal.appendChild(opt.body);

    var row = document.createElement('div');
    row.className = 'close-row';
    (opt.actions || [{ label: '닫기', primary: true }]).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (a.primary ? ' primary' : '') + (a.danger ? ' danger' : '');
      b.textContent = a.label;
      b.addEventListener('click', function () {
        if (a.onClick) a.onClick();
        close();
      });
      row.appendChild(b);
    });
    modal.appendChild(row);
    back.appendChild(modal);

    function close() {
      back.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(ev) { if (ev.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    back.addEventListener('pointerdown', function (ev) {
      if (ev.target === back) close();
    });
    modalRoot.appendChild(back);
    return { close: close, el: modal };
  }

  function closeAllModals() {
    modalRoot.innerHTML = '';
  }

  /* ---------------- 공단 선택 / 지도 ---------------- */
  function pickFaction(mode) {
    var body = document.createElement('div');
    var grid = document.createElement('div');
    grid.className = 'pick-grid';
    FACTIONS.forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      var isCurrent = state.current === f.id;
      var isHome = state.home === f.id;
      b.innerHTML =
        '<img class="thumb" alt="" src="' + f.bg + '">' +
        (isHome ? '<span class="tick">내 소속</span>' : '') +
        '<div class="meta"><b>' + f.emoji + ' ' + f.name + '</b>' +
        '<span>' + f.motto + ' · 명성 ' + fmt(state.score[f.id] || 0) + '</span></div>';
      b.addEventListener('click', function () {
        if (mode === 'start') {
          state.home = f.id;
          state.current = f.id;
          save();
          closeAllModals();
          renderYard();
          log('🏢 ' + f.name + '에 입사했습니다! 첫 출근을 축하합니다.', 'info');
          toast(f.name + ' 소속으로 시작합니다!', 'gold');
          setTimeout(openHelp, 700);
        } else {
          closeAllModals();
          travelTo(f.id);
        }
      });
      grid.appendChild(b);
    });
    body.appendChild(grid);

    showModal({
      title: mode === 'start' ? '소속 공단을 선택하세요' : '🗺️ 공단 지도',
      sub: mode === 'start'
        ? '한 곳을 골라 첫 출근을 시작하세요. 언제든 다른 공단 마당으로 방문할 수 있습니다.'
        : '방문할 공단을 고르세요. 판다 테러가 난 곳에는 🐼 표시가 있습니다.',
      body: body,
      actions: mode === 'start' ? [] : [{ label: '닫기', primary: true }]
    });
  }

  function travelTo(id) {
    if (!BY_ID[id] || state.current === id) return;
    state.current = id;
    save();
    renderYard();
    var f = BY_ID[id];
    if (id === state.home) log('🏠 내 마당(' + f.short + ')으로 돌아왔습니다.', 'info');
    else log('🚶 ' + f.name + ' 마당에 방문했습니다.', 'info');
    if (activeTerror(id)) {
      toast('🐼 판다가 ' + f.short + ' 창문을 뜯고 있습니다!', 'panda');
      log('🐼 ' + f.name + '에서 판다가 창문을 뜯어먹는 현장을 목격했습니다.', 'panda');
    }
  }

  /* ---------------- 액션 ---------------- */
  function spend(cost) {
    if (state.coins < cost) {
      toast('코인이 부족합니다. (' + cost + '🪙 필요)', '');
      log('코인이 부족해 ' + cost + '🪙 액션을 못 했습니다.');
      return false;
    }
    state.coins -= cost;
    return true;
  }

  function atHomeOrNotify() {
    if (state.current !== state.home) {
      toast('내 마당(' + BY_ID[state.home].short + ')에 배치했습니다.', '');
      log('🏠 ' + BY_ID[state.home].short + ' 마당에 배치했습니다. (지금은 ' + BY_ID[state.current].short + ' 방문 중)');
      return false;
    }
    return true;
  }

  function doHire() {
    if (!spend(ACTIONS.hire.cost)) return;
    state.staff.man += 1;
    state.score[state.home] = (state.score[state.home] || 0) + 2;
    if (atHomeOrNotify()) {
      spawnNpc('man', { name: '' });
      say(entities[entities.length - 1], '새로 입사했어요!');
    }
    log('👔 직원을 소환했습니다. (−30🪙) 마당이 붐비네요.', 'coin');
    renderHud();
    save();
  }

  function doDancer() {
    if (!spend(ACTIONS.dancer.cost)) return;
    state.staff.dancer += 1;
    state.score[state.home] = (state.score[state.home] || 0) + 3;
    if (atHomeOrNotify()) {
      spawnNpc('dancer');
      say(entities[entities.length - 1], '칼퇴의 조건, 댄서 고용 완료!');
    }
    log('💃 칼퇴 댄서를 고용했습니다. (−50🪙) 초당 코인이 자동으로 쌓입니다.', 'coin');
    renderHud();
    save();
  }

  function doTruck() {
    if (state.staff.truck) {
      state.coins += 15;
      if (state.current === state.home) {
        var t = entities.filter(function (e) { return e.kind === 'truck'; })[0];
        if (t) say(t, '따끈한 붕어빵 대령이요! (+15🪙)');
        floatAt(1390, 700, '+15🪙');
      }
      log('🐟 붕어빵을 팔았습니다. (+15🪙)', 'coin');
      renderHud();
      save();
      return;
    }
    if (!spend(ACTIONS.truck.cost)) return;
    state.staff.truck = true;
    state.score[state.home] = (state.score[state.home] || 0) + 2;
    if (atHomeOrNotify()) spawnTruck();
    log('🐟 마당에 붕어빵 트럭이 들어왔습니다! (−80🪙)', 'coin');
    renderHud();
    save();
  }

  function openTerrorPicker() {
    if (state.coins < ACTIONS.panda.cost) {
      toast('판다 테러에는 120🪙이 필요합니다.', 'panda');
      return;
    }
    var body = document.createElement('div');
    body.className = 'terror-list';
    var others = FACTIONS.filter(function (f) { return f.id !== state.home; });
    others.forEach(function (f) {
      var active = activeTerror(f.id);
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'terror-row';
      row.innerHTML =
        '<span class="em">🐼</span>' +
        '<span><b>' + f.name + '</b><small>' +
        (active
          ? '이미 판다가 활동 중입니다 (약 ' + Math.ceil((active.end - Date.now()) / 1000) + '초 남음)'
          : '명성 ' + fmt(state.score[f.id] || 0) + ' · 창문을 뜯어올 수 있습니다') +
        '</small></span>' +
        '<span class="go">' + (active ? '한 번 더' : '보내기 →') + '</span>';
      row.addEventListener('click', function () {
        closeAllModals();
        sendPanda(f.id);
      });
      body.appendChild(row);
    });
    showModal({
      title: '🐼 판다 테러',
      sub: '창문 뜯기 판다를 다른 공단에 보냅니다. 22초 뒤 판다가 창문을 물고 돌아와 +150🪙과 창문 1개를 남깁니다.',
      body: body,
      actions: [{ label: '취소' }]
    });
  }

  function sendPanda(targetId) {
    if (!spend(ACTIONS.panda.cost)) return;
    var now = Date.now();
    state.terrors.push({ id: 't' + now + Math.random().toString(36).slice(2, 6), target: targetId, start: now, end: now + 22000 });
    state.score[state.home] = (state.score[state.home] || 0) + 4;
    var f = BY_ID[targetId];
    log('🐼 판다를 ' + f.name + '에 보냈습니다. 창문이 위험합니다! (−120🪙)', 'panda');
    toast('🐼 판다가 ' + f.short + '로 출발했습니다!', 'panda');
    if (state.current === targetId) {
      spawnPanda();
    }
    renderHud();
    save();
  }

  function completeTerror(t) {
    var f = BY_ID[t.target];
    state.coins += 150;
    state.windows += 1;
    state.score[t.target] = Math.max(0, (state.score[t.target] || 0) - 8);
    state.score[state.home] = (state.score[state.home] || 0) + 2;
    log('🐼 판다가 ' + f.name + ' 창문을 뜯어왔습니다! (+150🪙, 창문 ' + state.windows + '개)', 'panda');
    toast('🐼 창문 회수 완료! +150🪙 (창문 ' + state.windows + '개)', 'panda');
    if (state.current === t.target) {
      var pd = entities.filter(function (e) { return e.kind === 'panda'; })[0];
      if (pd) {
        floatAt(pd.x, pd.y - 110, '💨', '');
        pd.el.remove();
        entities = entities.filter(function (e) { return e !== pd; });
      }
    }
    renderHud();
    save();
  }

  function celebrate() {
    state.gauge = Math.max(0, state.gauge - 100);
    state.coins += 200;
    state.score[state.home] = (state.score[state.home] || 0) + 6;
    log('🎉 칼퇴 성공! 마당의 기세가 100%를 찍었습니다. (+200🪙)', 'coin');
    toast('🎉 칼퇴 성공! 보너스 +200🪙', 'gold', 3400);
    confetti();
    renderHud();
    save();
  }

  function confetti() {
    var wrap = document.createElement('div');
    wrap.className = 'confetti';
    var colors = ['#ffd54a', '#5eead4', '#ff8fa3', '#93c5fd', '#c4b5fd'];
    for (var i = 0; i < 46; i++) {
      var p = document.createElement('i');
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.6) + 's';
      p.style.animationDelay = (Math.random() * 0.5) + 's';
      wrap.appendChild(p);
    }
    document.body.appendChild(wrap);
    setTimeout(function () { wrap.remove(); }, 3800);
  }

  /* ---------------- 상호작용 ---------------- */
  function interact(e) {
    var now = Date.now();
    if (e.cooldown && now < e.cooldown) return;
    e.cooldown = now + 320;

    if (e.kind === 'player') {
      say(e, pick(['어디로 가볼까?', '오늘도 칼퇴 각?', '마당을 탭하면 걸어갑니다!']));
      return;
    }
    if (e.kind === 'truck') {
      state.coins += 15;
      say(e, pick(LINES.truck));
      floatAt(e.x, e.y - 120, '+15🪙');
      log('🐟 붕어빵 판매 +15🪙', 'coin');
      renderHud();
      save();
      return;
    }
    if (e.kind === 'panda') {
      say(e, pick(LINES.panda));
      return;
    }
    if (e.kind === 'dancer') {
      state.coins += 12;
      say(e, pick(LINES.dancer));
      floatAt(e.x, e.y - 96, '+12🪙');
      renderHud();
      save();
      return;
    }
    if (e.kind === 'puppy') {
      state.coins += 8;
      say(e, pick(LINES.puppy));
      floatAt(e.x, e.y - 70, '+8🪙');
      renderHud();
      save();
      return;
    }
    // 직원
    var fac = BY_ID[state.current] || FACTIONS[0];
    state.coins += 5;
    say(e, state.current === state.home ? pick(LINES.man.concat(LINES.woman)) : pick(fac.lines));
    floatAt(e.x, e.y - 92, '+5🪙');
    renderHud();
    save();
  }

  /* ---------------- 입력(탭 / 드래그) ---------------- */
  var drag = null;

  cameraEl.addEventListener('pointerdown', function (ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    drag = {
      id: ev.pointerId,
      x: ev.clientX,
      y: ev.clientY,
      camX: cam.x,
      camY: cam.y,
      moved: false,
      t: Date.now()
    };
    try { cameraEl.setPointerCapture(ev.pointerId); } catch (err) { /* 무시 */ }
  });

  cameraEl.addEventListener('pointermove', function (ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    var dx = ev.clientX - drag.x;
    var dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 9) {
      drag.moved = true;
      cameraEl.classList.add('dragging');
    }
    if (drag.moved) {
      cam.x = drag.camX + dx;
      cam.y = drag.camY + dy;
      clampCam();
      applyCam();
      camFreeUntil = Date.now() + 2600;
    }
  });

  function endDrag(ev) {
    if (!drag || (ev && ev.pointerId !== drag.id)) return;
    var d = drag;
    drag = null;
    cameraEl.classList.remove('dragging');
    try { cameraEl.releasePointerCapture(d.id); } catch (err) { /* 무시 */ }
    if (d.moved) return;
    if (Date.now() - d.t > 700) return;
    handleTap(ev ? ev.clientX : d.x, ev ? ev.clientY : d.y, ev ? ev.target : null);
  }

  cameraEl.addEventListener('pointerup', endDrag);
  cameraEl.addEventListener('pointercancel', function (ev) {
    drag = null;
    cameraEl.classList.remove('dragging');
  });

  function handleTap(clientX, clientY, target) {
    // 포인터 캡처 때문에 target이 카메라일 수 있으므로 화면 좌표로 다시 찾는다
    var el = document.elementFromPoint(clientX, clientY) || target;
    var hitEl = el && el.closest ? el.closest('.entity') : null;
    if (hitEl) {
      var found = entities.filter(function (e) { return e.el === hitEl; })[0];
      if (found) { interact(found); return; }
    }
    // 월드 좌표로 변환
    var rect = stageEl.getBoundingClientRect();
    var wx = (clientX - rect.left) / cam.s;
    var wy = (clientY - rect.top) / cam.s;
    wx = Math.max(WALK.x1, Math.min(WALK.x2, wx));
    wy = Math.max(WALK.y1, Math.min(WALK.y2, wy));
    if (!player) return;
    player.tx = wx;
    player.ty = wy;
    camFreeUntil = 0;
    setMarker(wx, wy);
    player.el.classList.add('walking');
  }

  // 키보드: 방향키로도 걸을 수 있게 (PC 편의)
  document.addEventListener('keydown', function (ev) {
    if (modalRoot.children.length) return;
    if (!player) return;
    var step = ev.shiftKey ? 90 : 40;
    var moved = true;
    if (ev.key === 'ArrowLeft' || ev.key === 'a') player.tx = Math.max(WALK.x1, player.x - step);
    else if (ev.key === 'ArrowRight' || ev.key === 'd') player.tx = Math.min(WALK.x2, player.x + step);
    else if (ev.key === 'ArrowUp' || ev.key === 'w') player.ty = Math.max(WALK.y1, player.y - step);
    else if (ev.key === 'ArrowDown' || ev.key === 's') player.ty = Math.min(WALK.y2, player.y + step);
    else moved = false;
    if (moved) {
      player.ty = Math.max(WALK.y1, Math.min(WALK.y2, player.ty));
      setMarker(player.tx, player.ty);
      camFreeUntil = 0;
      ev.preventDefault();
    }
  });

  /* ---------------- 도움말 ---------------- */
  function openHelp() {
    var body = document.createElement('div');
    body.innerHTML =
      '<table class="design-table">' +
      '<tr><td>이동</td><td>마당 바닥을 <b>탭/클릭</b>하면 그 자리로 걸어갑니다. <b>드래그</b>하면 화면을 둘러봅니다.</td></tr>' +
      '<tr><td>직원 소환 👔</td><td>30🪙 · 마당에 직원이 늘어납니다. 직원을 탭하면 +5🪙.</td></tr>' +
      '<tr><td>칼퇴 댄서 💃</td><td>50🪙 · 고용하면 <b>초당 2🪙</b>이 자동으로 쌓입니다. 탭하면 +12🪙.</td></tr>' +
      '<tr><td>붕어빵 트럭 🐟</td><td>80🪙 · 트럭을 세우고, 이후 버튼으로 팔면 +15🪙 (초당 3🪙 자동).</td></tr>' +
      '<tr><td>판다 테러 🐼</td><td>120🪙 · 다른 공단에 판다를 보냅니다. 22초 뒤 창문을 물고 돌아와 +150🪙.</td></tr>' +
      '<tr><td>칼퇴 게이지</td><td>마당이 붐빌수록 차오릅니다. 100% 달성 시 <b>+200🪙</b> 보너스.</td></tr>' +
      '<tr><td>공단 방문</td><td>상단 공단 칩이나 🗺️ 버튼으로 다른 공단 마당에 놀러 갈 수 있습니다.</td></tr>' +
      '</table>';
    showModal({
      title: '🎮 플레이 방법 — 1단계',
      sub: '내 캐릭터(' + (state.playerName || '나') + ')로 4대 공단 대항전의 시작을 열어 보세요.',
      body: body,
      actions: [{ label: '알겠습니다', primary: true }]
    });
  }

  /* ---------------- 초기화 ---------------- */
  function bind() {
    actionBtns.hire = document.getElementById('act-hire');
    actionBtns.dancer = document.getElementById('act-dancer');
    actionBtns.truck = document.getElementById('act-truck');
    actionBtns.panda = document.getElementById('act-panda');

    actionBtns.hire.addEventListener('click', doHire);
    actionBtns.dancer.addEventListener('click', doDancer);
    actionBtns.truck.addEventListener('click', doTruck);
    actionBtns.panda.addEventListener('click', openTerrorPicker);

    document.getElementById('btnMap').addEventListener('click', function () { pickFaction('visit'); });
    document.getElementById('btnLog').addEventListener('click', openLog);
    document.getElementById('btnHelp').addEventListener('click', openHelp);
    document.getElementById('ticker').addEventListener('click', openLog);

    window.addEventListener('resize', function () {
      cam.s = computeScale();
      clampCam();
      applyCam();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () {
        cam.s = computeScale();
        focusCamera(true);
      }, 250);
    });
  }

  function startLoops() {
    // 1초 타이머: 자동 수입 · 게이지 · 테러 완료
    setInterval(function () {
      var st = state.staff;
      var gain = st.dancer * 2 + (st.truck ? 3 : 0);
      if (gain > 0) {
        state.coins += gain;
        if (Math.random() < 0.28 && player) floatAt(player.x + rnd(-30, 30), player.y - 110, '+' + gain + '🪙');
      }
      state.gauge += 0.35 + st.dancer * 0.9 + (st.man + st.woman) * 0.12 + st.puppy * 0.08 + (st.truck ? 0.5 : 0);
      if (state.gauge >= 100) celebrate();

      var now = Date.now();
      var remaining = [];
      for (var i = 0; i < state.terrors.length; i++) {
        var t = state.terrors[i];
        if (now >= t.end) completeTerror(t);
        else remaining.push(t);
      }
      state.terrors = remaining;

      renderHud();
      save();
    }, 1000);
  }

  function boot() {
    bind();
    computeScale();
    if (!state.home) {
      // 첫 실행: 임시로 배경만 깔고 선택 모달
      state.current = 'nhis';
      stageEl.style.backgroundImage = 'url("assets/bg-nhis.png")';
      if (cameraBg) cameraBg.style.backgroundImage = 'url("assets/bg-nhis.png")';
      renderHud();
      pickFaction('start');
    } else {
      renderYard();
    }
    applyCam();
    startLoops();
    log('🎮 company-tycoon 1단계에 접속했습니다. 마당을 탭해 이동해 보세요.');
    tickerEl.textContent = '마당을 탭하면 내 캐릭터가 걸어갑니다. 드래그하면 화면을 둘러봐요.';
  }

  boot();

  // TEMP DEBUG (진단용, 배포 전 제거)
  window.__T = {
    info: function () {
      return {
        n: entities.length,
        kinds: entities.map(function (e) { return e.kind; }),
        playerIn: entities.indexOf(player),
        playerElInDom: document.body.contains(player && player.el),
        sameEl: entities.some(function (e) { return e.el === document.querySelector('.entity.player'); })
      };
    },
    probe: function () {
      var p = entities.filter(function (e) { return e.kind === 'player'; })[0];
      var el = document.querySelector('.entity.player');
      var before = p ? p.cooldown : -1;
      interact(p);
      return {
        same: !!(p && p.el === el),
        before: before,
        after: p ? p.cooldown : -1,
        now: Date.now(),
        speech: !!(el && el.querySelector('.speech')),
        sayType: typeof say
      };
    },
    lastTap: null,
    tap: function (x, y) {
      var el = document.elementFromPoint(x, y);
      window.__T.lastTap = {
        hit: el ? el.tagName + '.' + el.className : null,
        closest: el && el.closest ? (el.closest('.entity己') ? 'match' : 'none') : 'x',
        closest2: el && el.closest ? (function () { var c = el.closest('.entity'); return c ? c.dataset.kind : null; })() : 'x'
      };
      handleTap(x, y, null);
      return window.__T.lastTap;
    }
  };
})();
