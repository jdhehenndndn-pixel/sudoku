// Судоку с точками — мини-апп для Домика.
(function () {
  'use strict';
  const tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? window.Telegram.WebApp : null;
  const $ = id => document.getElementById(id);
  const LV = { easy: 'Лёгкий', medium: 'Средний', hard: 'Сложный', expert: 'Эксперт' };
  const LV_ORDER = ['easy', 'medium', 'hard', 'expert'];
  const KIND = { all: 'Все точки', part: 'Не все точки' };
  const KIND_HINT = {
    all: 'Нет точки между клетками — значит, цифры там не подряд и не вдвое.',
    part: 'Нарисованы не все точки: отсутствие точки ничего не значит.',
  };

  // ---------- хранилище: облако Telegram + копия в браузере ----------
  const CS = tg && tg.CloudStorage && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9') ? tg.CloudStorage : null;
  const S = {
    keys() {
      return new Promise(res => {
        const local = Object.keys(localStorage).filter(k => k.startsWith('sk_')).map(k => k.slice(3));
        if (!CS) return res(local);
        CS.getKeys((e, k) => res(e ? local : k || []));
      });
    },
    async getMany(keys) {
      const out = {};
      if (!CS) { keys.forEach(k => (out[k] = localStorage.getItem('sk_' + k) || '')); return out; }
      for (let i = 0; i < keys.length; i += 20) {
        const part = keys.slice(i, i + 20);
        const v = await new Promise(res => CS.getItems(part, (e, r) => res(e ? {} : r || {})));
        part.forEach(k => (out[k] = v[k] || localStorage.getItem('sk_' + k) || ''));
      }
      return out;
    },
    set(k, v) { try { localStorage.setItem('sk_' + k, v); } catch (e) {} if (CS) CS.setItem(k, v, () => {}); },
    del(k) { localStorage.removeItem('sk_' + k); if (CS) CS.removeItem(k, () => {}); },
  };
  const parse = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };

  let settings = { bat: true, err: true, ans: false, timer: true, lv: 'medium', kind: 'all' };
  let chunks = {};      // ключ r_ГГГГММ_n -> массив записей
  let records = [];     // {t, l, k, s, h, m, b0, b1}
  let game = null;      // текущая игра
  let statsPeriod = 30, statsLevel = null;

  async function load() {
    const keys = (await S.keys()).filter(k => k.startsWith('r_') || k === 'cur' || k === 'set');
    const vals = await S.getMany(keys);
    settings = Object.assign(settings, parse(vals.set, {}));
    for (const k of keys) if (k.startsWith('r_')) { chunks[k] = parse(vals[k], []); records.push(...chunks[k]); }
    records.sort((a, b) => a.t - b.t);
    game = parse(vals.cur, null);
    if (game && (!game.sol || game.cur.length !== 81)) game = null;
  }
  const saveSettings = () => S.set('set', JSON.stringify(settings));
  function addRecord(r) {
    records.push(r);
    const d = new Date(r.t * 1000), pre = 'r_' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + '_';
    const mine = Object.keys(chunks).filter(k => k.startsWith(pre)).sort((a, b) => +a.split('_')[2] - +b.split('_')[2]);
    let key = mine[mine.length - 1];
    if (!key || JSON.stringify(chunks[key]).length > 3700) key = pre + mine.length;
    (chunks[key] = chunks[key] || []).push(r);
    S.set(key, JSON.stringify(chunks[key]));
  }
  let saveT = null;
  function saveGame(now) {
    if (!game) return;
    clearTimeout(saveT);
    const doSave = () => {
      if (!game) return;
      const g = Object.assign({}, game); delete g.undo;
      S.set('cur', JSON.stringify(g));
    };
    if (now) doSave(); else saveT = setTimeout(doSave, 1200);
  }

  // ---------- мелочи ----------
  const fmt = s => { s = Math.round(s); const h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(x).padStart(2, '0'); };
  const fmtShort = s => { s = Math.round(s); const m = (s / 60) | 0; return m + ':' + String(s % 60).padStart(2, '0'); };
  // день Саши начинается в 5 утра
  const dayOf = t => { const d = new Date(t * 1000 - 5 * 3600e3); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const now = () => Math.floor(Date.now() / 1000);
  const haptic = (type, v) => { try { if (tg && tg.HapticFeedback) type === 'n' ? tg.HapticFeedback.notificationOccurred(v) : type === 's' ? tg.HapticFeedback.selectionChanged() : tg.HapticFeedback.impactOccurred(v || 'light'); } catch (e) {} };
  const ROW = i => (i / 9) | 0, COL = i => i % 9, BOX = i => ((i / 27) | 0) * 3 + (((i % 9) / 3) | 0);
  const peers = i => { const out = []; for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) out.push(j); return out; };

  // ---------- экраны ----------
  let screen = 'home';
  function show(name) {
    screen = name;
    ['home', 'game', 'stats', 'rules'].forEach(s => $(s).classList.toggle('hidden', s !== name));
    $('nav').classList.toggle('hidden', name === 'game');
    document.querySelectorAll('#nav div').forEach(d => d.classList.toggle('on', d.dataset.go === name));
    if (tg) { name === 'game' ? tg.BackButton.show() : tg.BackButton.hide(); }
    if (name === 'home') renderHome();
    if (name === 'stats') renderStats();
    if (name !== 'game') saveGame(true);
  }
  document.querySelectorAll('#nav div').forEach(d => (d.onclick = () => { haptic('s'); show(d.dataset.go); }));

  // ---------- шторка ----------
  function sheet(html, onBg) {
    $('sheetBody').innerHTML = html;
    $('sheet').classList.remove('hidden');
    $('sheet').onclick = e => { if (e.target === $('sheet') && onBg) { closeSheet(); onBg(); } };
  }
  const closeSheet = () => $('sheet').classList.add('hidden');

  const BAT_NAMES = ['', 'совсем без сил', 'грустно', 'так себе', 'спокойно', 'хорошо'];
  function askBattery(after, cb) {
    sheet(`<div class="ask"><div class="bubble">${after ? 'а теперь как ты?' : 'как ты сейчас?'}</div>
      <div class="faces">${[1, 2, 3, 4, 5].map(n => `<button data-b="${n}">${Mascot.face(Mascot.MOODS[n - 1])}${BAT_NAMES[n]}</button>`).join('')}</div>
      <p class="hint" style="text-align:center">${after ? 'Сравню с тем, что было до игры.' : 'Отмечу перед игрой и после. Потом станет видно, помогает ли судоку.'}</p>
      <button class="link" data-b="0">пропустить</button></div>`, () => cb(null));
    $('sheetBody').querySelectorAll('[data-b]').forEach(b => (b.onclick = () => { haptic('s'); closeSheet(); cb(+b.dataset.b || null); }));
  }
  const greet = () => { const h = new Date().getHours(); return (h >= 5 && h < 12 ? 'доброе утро' : h < 17 ? 'добрый день' : h < 23 ? 'добрый вечер' : 'доброй ночи') + ', Саша'; };

  // ---------- главная ----------
  function renderHome() {
    const today = dayOf(now()), done = records.filter(r => dayOf(r.t) === today);
    $('hello').textContent = greet();
    $('todayLine').textContent = done.length
      ? `Сегодня решено: ${done.length} · последняя за ${fmtShort(done[done.length - 1].s)}`
      : records.length ? 'Сегодня ещё не играла' : 'Первая партия впереди';
    if (game) {
      const filled = game.cur.split('').filter(x => x !== '0').length;
      $('contInfo').textContent = `${LV[game.lv]} · ${fmt(game.sec)} · заполнено ${Math.round(filled / 81 * 100)}%`;
      $('contCard').classList.remove('hidden');
    } else $('contCard').classList.add('hidden');
    document.querySelectorAll('#levels .chip').forEach(c => c.classList.toggle('on', c.dataset.lv === settings.lv));
    document.querySelectorAll('#kind button').forEach(c => c.classList.toggle('on', c.dataset.k === settings.kind));
    $('kindHint').textContent = KIND_HINT[settings.kind];
    $('setBat').checked = settings.bat; $('setErr').checked = settings.err; $('setAns').checked = settings.ans; $('setTimer').checked = settings.timer;
  }
  document.querySelectorAll('#levels .chip').forEach(c => (c.onclick = () => { haptic('s'); settings.lv = c.dataset.lv; saveSettings(); renderHome(); }));
  document.querySelectorAll('#kind button').forEach(c => (c.onclick = () => { haptic('s'); settings.kind = c.dataset.k; saveSettings(); renderHome(); }));
  $('setBat').onchange = e => { settings.bat = e.target.checked; saveSettings(); };
  $('setErr').onchange = e => { settings.err = e.target.checked; saveSettings(); };
  $('setAns').onchange = e => { settings.ans = e.target.checked; saveSettings(); };
  $('setTimer').onchange = e => { settings.timer = e.target.checked; saveSettings(); };
  $('contCard').onclick = () => openGame();
  $('newGame').onclick = () => {
    if (game) {
      sheet(`<h3>Начать новую?</h3><p>Начатая игра (${LV[game.lv]}, ${fmt(game.sec)}) закроется. В статистику она не попадёт, ничего страшного.</p>
        <button class="btn" id="shNew">Начать новую</button><button class="btn ghost" id="shBack">Вернуться к начатой</button>`, () => {});
      $('shNew').onclick = () => { closeSheet(); game = null; S.del('cur'); startNew(); };
      $('shBack').onclick = () => { closeSheet(); openGame(); };
    } else startNew();
  };

  function startNew() {
    const go = b0 => {
      sheet(`<h3>Собираю головоломку…</h3><div class="spin"></div>`);
      setTimeout(() => {
        const p = Kropki.generate(settings.lv, settings.kind);
        game = Object.assign(p, {
          cur: p.sol.split('').map((d, i) => (p.giv[i] === '1' ? d : '0')).join(''),
          notes: new Array(81).fill(0), sec: 0, hints: 0, mist: 0, b0: b0, st: now(),
        });
        closeSheet(); saveGame(true); openGame(true);
      }, 60);
    };
    settings.bat ? askBattery(false, go) : go(null);
  }

  // ---------- игра ----------
  let sel = -1, pencil = false, undo = [], paused = false, cells = [], dots = [], peerCache = [];
  for (let i = 0; i < 81; i++) peerCache[i] = peers(i);

  function openGame(fresh) {
    if (!game) return;
    sel = -1; undo = []; paused = false; pencil = false;
    $('pencil').classList.remove('on'); $('pad').classList.remove('pen');
    $('gLevel').textContent = LV[game.lv]; $('gKind').textContent = KIND[game.kind].toLowerCase();
    if (!$('sleepCat').innerHTML) $('sleepCat').innerHTML = Mascot.face('sleepy', 'width:96px');
    buildBoard();
    show('game');
    render();
    if (fresh) haptic('i', 'medium');
  }

  function buildBoard() {
    const b = $('board'); b.innerHTML = ''; cells = [];
    for (let i = 0; i < 81; i++) {
      const r = ROW(i), c = COL(i), d = document.createElement('div');
      d.className = 'cell' + (c % 3 === 2 && c < 8 ? ' br' : '') + (r % 3 === 2 && r < 8 ? ' bb' : '') + (c === 8 ? ' lc' : '') + (r === 8 ? ' lr' : '') + (game.giv[i] === '1' ? ' g' : '');
      d.onclick = () => { sel = i; haptic('s'); render(); };
      b.appendChild(d); cells.push(d);
    }
    dots = [];
    const dot = (t, x, y, a, c2) => { const s = document.createElement('span'); s.className = 'd ' + t; s.style.left = x * 100 + '%'; s.style.top = y * 100 + '%'; b.appendChild(s); dots.push({ el: s, a, b: c2, T: t === 'w' ? 0 : 1 }); };
    for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) { const t = game.h[r * 8 + c]; if (t !== '.') dot(t, (c + 1) / 9, (r + 0.5) / 9, r * 9 + c, r * 9 + c + 1); }
    for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) { const t = game.v[r * 9 + c]; if (t !== '.') dot(t, (c + 0.5) / 9, (r + 1) / 9, r * 9 + c, r * 9 + c + 9); }
    const p = $('pad'); p.innerHTML = '';
    for (let d = 1; d <= 9; d++) { const btn = document.createElement('button'); btn.onclick = () => put(d); p.appendChild(btn); }
  }

  function render() {
    const cur = game.cur, sv = sel >= 0 ? +cur[sel] : 0;
    const { cells: bad, dots: badDots } = conflicts(cur);
    const wrong = new Set();
    for (let i = 0; i < 81; i++) {
      const v = +cur[i]; if (!v || game.giv[i] === '1') continue;
      if ((settings.err && bad.has(i)) || (settings.ans && v !== +game.sol[i])) wrong.add(i);
    }
    dots.forEach((dt, k) => dt.el.classList.toggle('bad', settings.err && badDots.has(k)));
    for (let i = 0; i < 81; i++) {
      const d = cells[i], v = +cur[i];
      const inPeer = sel >= 0 && i !== sel && (ROW(i) === ROW(sel) || COL(i) === COL(sel) || BOX(i) === BOX(sel));
      d.classList.toggle('sel', i === sel);
      d.classList.toggle('peer', inPeer);
      d.classList.toggle('err', wrong.has(i));
      d.classList.toggle('same', i !== sel && sv > 0 && v === sv && !wrong.has(i));
      d.classList.toggle('hinted', !!(game.hinted && game.hinted[i]) && !wrong.has(i));
      if (v) { const h = `<span class="v">${v}</span>`; if (d.innerHTML !== h) d.innerHTML = h; }
      else if (game.notes[i]) {
        let h = '<div class="notes">'; for (let n = 1; n <= 9; n++) h += '<i>' + (game.notes[i] & (1 << n) ? n : '') + '</i>'; d.innerHTML = h + '</div>';
      } else d.textContent = '';
    }
    const pad = $('pad').children;
    for (let n = 1; n <= 9; n++) {
      // считаем только цифры без конфликтов по правилам: неверная не «съедает» остаток
      let placed = 0; for (let i = 0; i < 81; i++) if (+cur[i] === n && !bad.has(i)) placed++;
      const left = 9 - placed;
      pad[n - 1].innerHTML = n + '<small>' + (left > 0 ? left : '') + '</small>';
      pad[n - 1].classList.toggle('done', left <= 0);
    }
    $('hintBadge').textContent = game.hints; $('hintBadge').classList.toggle('hidden', !game.hints);
    $('timer').textContent = settings.timer ? fmt(game.sec) : '· · ·';
    $('paused').classList.toggle('hidden', !paused);
    $('pzIcon').textContent = paused ? '▶' : '❚❚';
  }

  // конфликты по правилам: повтор в строке/столбце/квадрате и нарушенные точки
  function conflicts(cur) {
    const out = new Set(), bd = new Set();
    for (let i = 0; i < 81; i++) { const v = +cur[i]; if (!v) continue; for (const j of peerCache[i]) if (+cur[j] === v) { out.add(i); break; } }
    dots.forEach((dt, k) => { const a = +cur[dt.a], b = +cur[dt.b]; if (a && b && !Kropki.ok(a, b, dt.T)) { bd.add(k); out.add(dt.a); out.add(dt.b); } });
    return { cells: out, dots: bd };
  }
  const setCur = (i, d) => { game.cur = game.cur.slice(0, i) + d + game.cur.slice(i + 1); };

  function put(d) {
    if (!game || paused) return;
    if (sel < 0) { haptic('n', 'warning'); return; }
    if (game.giv[sel] === '1') return;
    undo.push({ i: sel, v: game.cur[sel], n: game.notes[sel], peers: null });
    if (pencil) {
      if (game.cur[sel] !== '0') { undo.pop(); return; }
      game.notes[sel] ^= 1 << d; haptic('s');
    } else {
      if (+game.cur[sel] === d) { undo.pop(); haptic('s'); return; }
      else {
        setCur(sel, d); game.notes[sel] = 0;
        if (game.hinted) game.hinted[sel] = 0;
        const clash = conflicts(game.cur).cells.has(sel) || (settings.ans && d !== +game.sol[sel]);
        if (clash) { if (settings.err || settings.ans) game.mist++; haptic('n', 'warning'); }
        else {
          // убрать эту пометку у соседей
          const changed = [];
          for (const j of peerCache[sel]) if (game.notes[j] & (1 << d)) { changed.push([j, game.notes[j]]); game.notes[j] &= ~(1 << d); }
          undo[undo.length - 1].peers = changed;
          haptic('i', 'light');
        }
      }
    }
    render(); saveGame(); checkDone();
  }

  $('pencil').onclick = () => { pencil = !pencil; $('pencil').classList.toggle('on', pencil); $('pad').classList.toggle('pen', pencil); haptic('s'); };
  $('erase').onclick = () => {
    if (sel < 0 || game.giv[sel] === '1' || paused) return;
    undo.push({ i: sel, v: game.cur[sel], n: game.notes[sel] });
    setCur(sel, '0'); game.notes[sel] = 0; haptic('s'); render(); saveGame();
  };
  $('undo').onclick = () => {
    const u = undo.pop(); if (!u || paused) return;
    setCur(u.i, u.v); game.notes[u.i] = u.n;
    if (u.peers) u.peers.forEach(([j, n]) => (game.notes[j] = n));
    sel = u.i; haptic('s'); render(); saveGame();
  };
  $('hint').onclick = () => {
    if (paused) return;
    let i = sel;
    if (i < 0 || game.giv[i] === '1' || game.cur[i] === game.sol[i]) {
      const empty = []; for (let j = 0; j < 81; j++) if (game.cur[j] !== game.sol[j]) empty.push(j);
      if (!empty.length) return;
      i = empty[(Math.random() * empty.length) | 0];
    }
    undo.push({ i, v: game.cur[i], n: game.notes[i] });
    setCur(i, game.sol[i]); game.notes[i] = 0; game.hints++; sel = i; (game.hinted = game.hinted || {})[i] = 1;
    render(); cells[i].classList.add('pop'); setTimeout(() => cells[i] && cells[i].classList.remove('pop'), 400);
    haptic('i', 'medium'); saveGame(); checkDone();
  };
  const togglePause = () => { paused = !paused; haptic('s'); render(); saveGame(true); };
  $('pauseBtn').onclick = togglePause; $('resume').onclick = togglePause;

  // таймер идёт, только когда открыта игра и приложение на экране
  setInterval(() => {
    if (!game || screen !== 'game' || paused || document.hidden) return;
    game.sec++;
    $('timer').textContent = settings.timer ? fmt(game.sec) : '· · ·';
    if (game.sec % 5 === 0) saveGame();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(true); });

  // клавиатура на компьютере
  document.addEventListener('keydown', e => {
    if (screen !== 'game') return;
    if (e.key >= '1' && e.key <= '9') put(+e.key);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') $('erase').onclick();
    else if (e.key === 'p' || e.key === 'з') $('pencil').onclick();
    else if (e.key.startsWith('Arrow')) {
      if (sel < 0) sel = 40;
      else { const r = ROW(sel), c = COL(sel); sel = e.key === 'ArrowUp' ? ((r + 8) % 9) * 9 + c : e.key === 'ArrowDown' ? ((r + 1) % 9) * 9 + c : e.key === 'ArrowLeft' ? r * 9 + (c + 8) % 9 : r * 9 + (c + 1) % 9; }
      render(); e.preventDefault();
    }
  });

  function checkDone() {
    if (game.cur !== game.sol) return;
    clearTimeout(saveT);
    const g = game; game = null; S.del('cur');
    haptic('n', 'success');
    const prev = records.filter(r => r.l === g.lv && r.k === g.kind);
    const best = prev.length ? Math.min(...prev.map(r => r.s)) : null;
    const rec = { t: now(), l: g.lv, k: g.kind, s: g.sec, h: g.hints, m: g.mist, b0: g.b0 || 0, b1: 0 };
    const finish = b1 => {
      rec.b1 = b1 || 0; addRecord(rec);
      // слова на цветах: по тому, как прошла партия
      const words = ['ты справилась'];
      if (!g.hints) words.push('и сама, без подсказок'); else words.push('и не сдалась');
      if (best !== null && g.sec < best) words.push('быстрее, чем раньше'); else if (!prev.length) words.push(`первая на уровне «${LV[g.lv].toLowerCase()}»`); else words.push('и не торопилась');
      words.push(rec.b0 && rec.b1 > rec.b0 ? 'и стало чуть легче' : 'ты молодец');
      const fl = ['#A18AA8', '#8EA58C', '#ECB8C2', '#C9BBD0'];
      const third = best !== null ? `<div><b>${g.sec < best ? '−' + fmtShort(best - g.sec) : fmtShort(best)}</b><small>${g.sec < best ? 'к лучшему' : 'твоё лучшее'}</small></div>` : (settings.err || settings.ans ? `<div><b>${g.mist}</b><small>${plural(g.mist, 'ошибка', 'ошибки', 'ошибок')}</small></div>` : `<div><b>${LV[g.lv].toLowerCase()}</b><small>уровень</small></div>`);
      sheet(`<div class="done"><h3>Готово!</h3>
        <div class="bloom">
          <div class="fl" style="left:0;top:4px">${Mascot.flower(fl[0], 42)}${words[0]}</div>
          <div class="fl" style="right:0;top:0">${Mascot.flower(fl[1], 38)}${words[1]}</div>
          <div class="fl" style="left:0;top:168px">${Mascot.flower(fl[2], 36)}${words[2]}</div>
          <div class="fl" style="right:0;top:176px">${Mascot.flower(fl[3], 40)}${words[3]}</div>
          <div class="cat">${Mascot.face('happy', 'width:150px;display:block')}${Mascot.paws('width:150px;margin-top:-24px;display:block')}</div>
        </div>
        <div class="res"><div><b>${fmt(g.sec)}</b><small>время</small></div><div><b>${g.hints}</b><small>${plural(g.hints, 'подсказка', 'подсказки', 'подсказок')}</small></div>${third}</div>
        <button class="btn" id="shMore">Ещё одну</button><button class="btn ghost" id="shEnough">На сегодня хватит</button>
        <button class="link" id="shStats">посмотреть итоги</button></div>`, () => show('home'));
      $('shMore').onclick = () => { closeSheet(); show('home'); startNew(); };
      $('shEnough').onclick = () => { closeSheet(); show('home'); if (tg) setTimeout(() => tg.close(), 250); };
      $('shStats').onclick = () => { closeSheet(); show('stats'); };
    };
    setTimeout(() => (settings.bat ? askBattery(true, finish) : finish(null)), 450);
  }

  // ---------- статистика ----------
  document.querySelectorAll('#period span').forEach(s => (s.onclick = () => { statsPeriod = +s.dataset.p; haptic('s'); renderStats(); }));

  function renderStats() {
    document.querySelectorAll('#period span').forEach(s => s.classList.toggle('on', +s.dataset.p === statsPeriod));
    const from = statsPeriod ? now() - statsPeriod * 86400 : 0;
    const rs = records.filter(r => r.t >= from);
    const body = $('statsBody');
    const month = new Date(Date.now() - 5 * 3600e3).toLocaleString('ru', { month: 'long' });
    $('statsTitle').textContent = statsPeriod === 30 ? 'Твой ' + month : statsPeriod === 7 ? 'Твоя неделя' : 'Все итоги';
    if (!rs.length) {
      body.innerHTML = `<div class="empty">${Mascot.face(records.length ? 'calm' : 'curious')}${records.length ? 'За этот период игр нет.<br>Загляни во «всё время».' : 'Здесь появятся графики,<br>когда решишь первую головоломку.'}</div>` + calendarCard();
      return;
    }
    const counts = {}; LV_ORDER.forEach(l => (counts[l] = rs.filter(r => r.l === l).length));
    if (!statsLevel || !counts[statsLevel]) statsLevel = LV_ORDER.reduce((a, b) => (counts[b] > counts[a] ? b : a));
    const lvRs = rs.filter(r => r.l === statsLevel);
    const best = Math.min(...lvRs.map(r => r.s));
    const clean = Math.round(rs.filter(r => !r.h).length / rs.length * 100);
    let h = `<div class="kpis">
      <div class="kpi"><b>${rs.length}</b><small>решено</small></div>
      <div class="kpi"><b>${fmtShort(best)}</b><small>рекорд · ${LV[statsLevel].toLowerCase()}</small></div>
      <div class="kpi"><b>${clean}%</b><small>без подсказок</small></div></div>`;

    h += `<div class="card"><div class="row"><h3>Время на решение</h3><span class="note">мин:сек</span></div>
      <div class="minichips">${LV_ORDER.filter(l => counts[l]).map(l => `<span data-l="${l}" class="${l === statsLevel ? 'on' : ''}">${LV[l]}</span>`).join('')}</div>
      ${lineChart(lvRs.slice(-15))}</div>`;

    const mx = Math.max(...Object.values(counts));
    h += `<div class="card"><h3>Решено по уровням</h3><div class="bars">${LV_ORDER.map(l => `<div class="b"><span>${LV[l]}</span><span class="t"><i style="width:${counts[l] / mx * 100}%"></i></span><span>${counts[l]}</span></div>`).join('')}</div></div>`;

    h += calendarCard();

    const withBat = rs.filter(r => r.b0 && r.b1);
    if (withBat.length) {
      const a0 = withBat.reduce((s, r) => s + r.b0, 0) / withBat.length, a1 = withBat.reduce((s, r) => s + r.b1, 0) / withBat.length;
      const better = withBat.filter(r => r.b1 > r.b0).length;
      const f = x => x.toFixed(1).replace('.', ',');
      const mood = x => Mascot.MOODS[Math.min(4, Math.max(0, Math.round(x) - 1))];
      h += `<div class="card"><div class="lbl">Батарейка</div><div class="moodrow">
        <div>${Mascot.face(mood(a0))}<b>${f(a0)}</b>до игры</div><span class="arrow">→</span>
        <div>${Mascot.face(mood(a1))}<b>${f(a1)}</b>после</div></div>
        <div class="handnote">${better ? `в ${better} ${plural(better, 'партии', 'партиях', 'партиях')} из ${withBat.length} после игры стало легче` : 'пока после игры не легче, чем до. это тоже честный ответ'}</div></div>`;
    }

    if (rs.length >= 4) h += todCard(rs);
    body.innerHTML = h;
    body.querySelectorAll('.minichips span').forEach(s => (s.onclick = () => { statsLevel = s.dataset.l; haptic('s'); renderStats(); }));
  }
  const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);

  function lineChart(rs) {
    if (rs.length < 2) return `<p class="hint">Нужно хотя бы две игры на этом уровне, чтобы нарисовать график. Пока одна: ${fmtShort(rs[0].s)}.</p>`;
    const v = rs.map(r => r.s), lo = Math.min(...v), hi = Math.max(...v), pad = Math.max(30, (hi - lo) * 0.15);
    const a = Math.max(0, lo - pad), b = hi + pad;
    const X = i => 34 + i * (260 / (v.length - 1)), Y = s => 110 - (s - a) / (b - a) * 95;
    const pts = v.map((s, i) => X(i) + ',' + Y(s)).join(' ');
    let g = '';
    [a + (b - a) * 0.15, a + (b - a) * 0.5, a + (b - a) * 0.85].forEach(s => (g += `<line x1="34" x2="296" y1="${Y(s)}" y2="${Y(s)}" stroke="#E7E3DA"/><text x="0" y="${Y(s) + 4}" font-size="10" font-weight="700" fill="#8E8694">${fmtShort(s)}</text>`));
    g += `<polygon points="${X(0)},110 ${pts} ${X(v.length - 1)},110" fill="#8EA58C" opacity=".18"/>`;
    g += `<polyline points="${pts}" fill="none" stroke="#A18AA8" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    const bi = v.indexOf(Math.min(...v));
    v.forEach((s, i) => (g += `<circle cx="${X(i)}" cy="${Y(s)}" r="${i === bi ? 4.5 : 2.5}" fill="${i === bi ? '#3F3646' : '#A18AA8'}"/>`));
    g += `<text x="34" y="127" font-size="10" font-weight="700" fill="#8E8694">${rs.length === 15 ? '15 игр назад' : 'первая'}</text><text x="296" y="127" font-size="10" text-anchor="end" font-weight="700" fill="#8E8694">последняя</text>`;
    return `<svg viewBox="0 0 300 130" width="100%">${g}</svg>`;
  }

  function calendarCard() {
    const t = new Date(Date.now() - 5 * 3600e3), y = t.getFullYear(), m = t.getMonth();
    const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), shift = (first.getDay() + 6) % 7;
    const per = {}; records.forEach(r => { const k = dayOf(r.t); per[k] = (per[k] || 0) + 1; });
    const month = first.toLocaleString('ru', { month: 'long' });
    let h = 'пн вт ср чт пт сб вс'.split(' ').map(d => `<i class="h">${d}</i>`).join('') + '<i class="x"></i>'.repeat(shift);
    let played = 0;
    for (let d = 1; d <= days; d++) {
      const n = per[y + '-' + (m + 1) + '-' + d] || 0; if (n) played++;
      const fl = ['#A18AA8', '#8EA58C', '#ECB8C2', '#C9BBD0'][d % 4];
      h += `<i class="${n ? 'p' : ''} ${d === t.getDate() ? 'today' : ''}">${n ? Mascot.flower(fl, 30, 'transparent') : ''}<span>${d}</span></i>`;
    }
    return `<div class="card"><div class="row"><h3>Дни игры</h3><span class="note">${month}, ${played} ${plural(played, 'день', 'дня', 'дней')}</span></div><div class="cal">${h}</div></div>`;
  }

  function todCard(rs) {
    const part = t => { const h = new Date(t * 1000).getHours(); return h >= 5 && h < 12 ? 0 : h < 17 ? 1 : h < 23 ? 2 : 3; };
    const names = ['утро', 'день', 'вечер', 'ночь'];
    const med = {}; LV_ORDER.forEach(l => { const v = rs.filter(r => r.l === l).map(r => r.s).sort((a, b) => a - b); if (v.length) med[l] = v[(v.length / 2) | 0]; });
    const P = [0, 1, 2, 3].map(() => ({ n: 0, ratio: 0 }));
    rs.forEach(r => { const p = P[part(r.t)]; p.n++; p.ratio += r.s / med[r.l]; });
    P.forEach(p => (p.ratio = p.n ? p.ratio / p.n : null));
    const ok = P.filter(p => p.n >= 2);
    let fastest = ok.length >= 2 ? P.indexOf(ok.reduce((a, b) => (b.ratio < a.ratio ? b : a))) : -1;
    if (fastest >= 0 && P[fastest].ratio > 0.97) fastest = -1;
    const mx = Math.max(...P.map(p => p.n));
    const cells = P.map((p, i) => `<div><i style="background:color-mix(in srgb, var(--accent) ${p.n ? 15 + p.n / mx * 65 : 0}%, var(--surface2));${p.n / mx > 0.6 ? 'color:#fff' : ''}">${p.n}</i>${names[i]}${i === fastest ? ' ⚡' : ''}</div>`).join('');
    const note = fastest >= 0 ? `Быстрее всего решаешь: ${names[fastest]} (на ${Math.round((1 - P[fastest].ratio) * 100)}% быстрее твоего обычного)` : 'Сколько игр в какое время суток';
    return `<div class="card"><h3>Когда играешь</h3><div class="tod">${cells}</div><p class="hint">${note}</p></div>`;
  }

  // ---------- старт ----------
  if (tg) {
    tg.ready(); tg.expand();
    try { tg.setHeaderColor('#FFFFF0'); tg.setBackgroundColor('#FFFFF0'); if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); } catch (e) {}
    tg.BackButton.onClick(() => show('home'));
  }
  load().then(() => show('home'));
})();
