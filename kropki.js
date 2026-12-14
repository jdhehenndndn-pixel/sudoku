// Судоку с точками (Kropki): генератор и проверка единственности решения.
// Белая точка: цифры подряд. Чёрная: одна вдвое больше другой.
// Вид "all": показаны все точки, отсутствие точки тоже правило.
// Вид "part": показаны не все точки, отсутствие точки ничего не значит.
(function (root) {
  'use strict';
  const ROW = i => (i / 9) | 0, COL = i => i % 9, BOX = i => ((i / 27) | 0) * 3 + (((i % 9) / 3) | 0);

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function rel(a, b) {
    const w = Math.abs(a - b) === 1, k = a === 2 * b || b === 2 * a;
    if (w && k) return Math.random() < 0.5 ? 'w' : 'b'; // пара 1 и 2
    return w ? 'w' : k ? 'b' : '.';
  }

  function solution() {
    const s = new Array(81).fill(0), R = new Array(9).fill(0), C = new Array(9).fill(0), B = new Array(9).fill(0);
    (function go(i) {
      if (i === 81) return true;
      const r = ROW(i), c = COL(i), b = BOX(i), used = R[r] | C[c] | B[b];
      for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
        const m = 1 << d; if (used & m) continue;
        s[i] = d; R[r] |= m; C[c] |= m; B[b] |= m;
        if (go(i + 1)) return true;
        R[r] &= ~m; C[c] &= ~m; B[b] &= ~m;
      }
      s[i] = 0; return false;
    })(0);
    return s;
  }

  // h[r*8+c]: между (r,c) и (r,c+1); v[r*9+c]: между (r,c) и (r+1,c)
  function makeEdges(s) {
    let h = '', v = '';
    for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) h += rel(s[r * 9 + c], s[r * 9 + c + 1]);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) v += rel(s[r * 9 + c], s[r * 9 + c + 9]);
    return { h, v };
  }

  // для каждой клетки: [сосед, тип, сосед, тип...]; тип 0 белая, 1 чёрная, 2 «точки нет» (только в виде all)
  function neighbors(h, v, full) {
    const nb = Array.from({ length: 81 }, () => []);
    const add = (i, j, t) => {
      let T; if (t === 'w') T = 0; else if (t === 'b') T = 1; else if (full) T = 2; else return;
      nb[i].push(j, T); nb[j].push(i, T);
    };
    for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) add(r * 9 + c, r * 9 + c + 1, h[r * 8 + c]);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) add(r * 9 + c, r * 9 + c + 9, v[r * 9 + c]);
    return nb;
  }

  function ok(a, b, T) {
    const w = Math.abs(a - b) === 1, k = a === 2 * b || b === 2 * a;
    return T === 0 ? w : T === 1 ? k : !w && !k;
  }

  // сколько решений (останавливается на limit); budget — предел шагов,
  // при превышении считаем «неоднозначно», чтобы генерация не зависала
  function count(grid, nb, limit, budget) {
    let steps = 0; budget = budget || Infinity;
    const g = grid.slice(), R = new Array(9).fill(0), C = new Array(9).fill(0), B = new Array(9).fill(0);
    for (let i = 0; i < 81; i++) if (g[i]) { const m = 1 << g[i]; R[ROW(i)] |= m; C[COL(i)] |= m; B[BOX(i)] |= m; }
    let n = 0;
    function cands(i) {
      let m = ~(R[ROW(i)] | C[COL(i)] | B[BOX(i)]) & 0x3FE;
      const L = nb[i];
      for (let k = 0; k < L.length && m; k += 2) {
        const x = g[L[k]]; if (!x) continue;
        for (let d = 1; d <= 9; d++) if ((m & (1 << d)) && !ok(d, x, L[k + 1])) m &= ~(1 << d);
      }
      return m;
    }
    function rec() {
      if (++steps > budget) { n = limit; return; }
      let best = -1, bm = 0, bc = 10;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        const m = cands(i); let c = 0; for (let t = m; t; t &= t - 1) c++;
        if (c < bc) { bc = c; best = i; bm = m; if (c === 0) return; if (c === 1) break; }
      }
      if (best < 0) { n++; return; }
      const r = ROW(best), c = COL(best), b = BOX(best);
      for (let d = 1; d <= 9; d++) {
        if (!(bm & (1 << d))) continue;
        const m = 1 << d;
        g[best] = d; R[r] |= m; C[c] |= m; B[b] |= m;
        rec();
        g[best] = 0; R[r] &= ~m; C[c] &= ~m; B[b] &= ~m;
        if (n >= limit) return;
      }
    }
    rec();
    return n;
  }

  // givens: сколько цифр оставить (минимум), keep: какая доля точек видна в виде part
  const LEVELS = {
    easy: { giv: 32, keep: 0.85 },
    medium: { giv: 22, keep: 0.7 },
    hard: { giv: 12, keep: 0.6 },
    expert: { giv: 0, keep: 0.5 },
  };

  function generate(level, kind) {
    const cfg = LEVELS[level] || LEVELS.medium, full = kind !== 'part';
    const s = solution();
    let { h, v } = makeEdges(s);
    if (!full) {
      const hide = str => str.split('').map(t => (t !== '.' && Math.random() > cfg.keep ? '.' : t)).join('');
      h = hide(h); v = hide(v);
    }
    const nb = neighbors(h, v, full);
    const grid = s.slice();
    let filled = 81;
    for (const i of shuffle([...Array(81).keys()])) {
      if (filled <= cfg.giv) break;
      const keepV = grid[i]; grid[i] = 0;
      if (count(grid, nb, 2, 4000) !== 1) grid[i] = keepV; else filled--;
    }
    return {
      lv: level, kind: full ? 'all' : 'part',
      sol: s.join(''), giv: grid.map(x => (x ? 1 : 0)).join(''), h, v,
    };
  }

  const api = { generate, count, neighbors, ok, solution, makeEdges, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Kropki = api;
})(this);
