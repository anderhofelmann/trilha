/* TRILHA — regras (trilha de 9, de 12 e de 3) e IA (negamax com poda alfa-beta,
   tabela de transposição e aprofundamento iterativo). JS puro: roda na página e no Web Worker. */
(function (root) {
  'use strict';

  /* ── tabuleiros ───────────────────────────────────────────────────
     Pontos numa grade 7×7 (x, y; y=0 em cima). Trilha de 9 e de 12: 3 quadrados
     (anéis 0 = externo, 1 = meio, 2 = interno), 8 pontos cada, no sentido horário
     a partir do canto de cima à esquerda. Trilha de 3: grade 3×3. */
  const RING = [[0, 0], [3, 0], [6, 0], [6, 3], [6, 6], [3, 6], [0, 6], [0, 3]];
  function ringCoords() {
    const c = [], f = (v, r) => (v === 0 ? r : v === 6 ? 6 - r : 3);
    for (let r = 0; r < 3; r++) for (const [x, y] of RING) c.push([f(x, r), f(y, r)]);
    return c;
  }
  function buildSquares(diagonals) {
    const coords = ringCoords(), mills = [], lines = [];
    for (let r = 0; r < 3; r++) for (const k of [0, 2, 4, 6]) mills.push([r * 8 + k, r * 8 + k + 1, r * 8 + (k + 2) % 8]);
    for (const k of [1, 3, 5, 7]) mills.push([k, 8 + k, 16 + k]);
    if (diagonals) for (const k of [0, 2, 4, 6]) mills.push([k, 8 + k, 16 + k]);
    for (const m of mills) lines.push(m);
    return {coords, mills, lines};
  }
  function buildThree() {
    const coords = [], mills = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) coords.push([x * 3, y * 3]);
    for (let i = 0; i < 3; i++) { mills.push([i * 3, i * 3 + 1, i * 3 + 2]); mills.push([i, i + 3, i + 6]); }
    mills.push([0, 4, 8]); mills.push([2, 4, 6]);
    return {coords, mills, lines: mills};
  }
  function adjFromLines(n, lines) {
    const adj = Array.from({length: n}, () => new Set());
    for (const l of lines) for (let i = 0; i < l.length - 1; i++) { adj[l[i]].add(l[i + 1]); adj[l[i + 1]].add(l[i]); }
    return adj.map(s => [...s].sort((a, b) => a - b));
  }
  function makeVariant(id, name, pieces, geo, capture) {
    const n = geo.coords.length, millsOf = Array.from({length: n}, () => []);
    geo.mills.forEach((m, i) => m.forEach(p => millsOf[p].push(i)));
    return {id, name, pieces, n, coords: geo.coords, mills: geo.mills, lines: geo.lines, adj: adjFromLines(n, geo.lines), millsOf, capture};
  }
  const VARIANTS = {
    9: makeVariant(9, 'Trilha de 9', 9, buildSquares(false), true),
    12: makeVariant(12, 'Trilha de 12', 12, buildSquares(true), true),
    3: makeVariant(3, 'Trilha de 3', 3, buildThree(), false),
  };
  const DEFAULT_RULES = {fly: true, millProtect: true};

  /* nome de um ponto, como no xadrez: colunas a-g, linhas 1-7 (de baixo para cima) */
  function colName(v, x) { return v === 3 ? 'abc'[x / 3] : 'abcdefg'[x]; }
  function rowName(v, y) { return v === 3 ? String(3 - y / 3) : String(7 - y); }
  function name(v, p) { const [x, y] = VARIANTS[v].coords[p]; return colName(v, x) + rowName(v, y); }
  function fmt(v, m) {
    if (!m) return '';
    let s = m.from >= 0 ? name(v, m.from) + '-' + name(v, m.to) : name(v, m.to);
    if (m.rem >= 0) s += ' ×' + name(v, m.rem);
    return s;
  }

  /* ── estado ────────────────────────────────────────────────────────
     {v, rules, b: Int8Array (1 brancas, -1 pretas, 0 vazio), hand: [brancas, pretas],
      side, quiet (meias-jogadas sem captura na fase de movimento)} */
  const hi = s => (s === 1 ? 0 : 1);
  function newState(v, rules) {
    const V = VARIANTS[v] || VARIANTS[9];
    return {v: V.id, rules: Object.assign({}, DEFAULT_RULES, rules || {}), b: new Int8Array(V.n), hand: [V.pieces, V.pieces], side: 1, quiet: 0};
  }
  function clone(st) { return {v: st.v, rules: Object.assign({}, st.rules), b: Int8Array.from(st.b), hand: st.hand.slice(), side: st.side, quiet: st.quiet}; }
  function plain(st) { return {v: st.v, rules: st.rules, b: Array.from(st.b), hand: st.hand.slice(), side: st.side, quiet: st.quiet}; }
  function fromPlain(o) { return {v: o.v, rules: Object.assign({}, DEFAULT_RULES, o.rules || {}), b: Int8Array.from(o.b), hand: o.hand.slice(), side: o.side, quiet: o.quiet || 0}; }

  function count(st, s) { let c = 0; for (let i = 0; i < st.b.length; i++) if (st.b[i] === s) c++; return c; }
  function inMill(V, b, p) { const s = b[p]; if (!s) return false; for (const mi of V.millsOf[p]) { const m = V.mills[mi]; if (b[m[0]] === s && b[m[1]] === s && b[m[2]] === s) return true; } return false; }
  /* a peça em p (já colocada) fecha moinho? */
  function closesMill(V, b, p) { return inMill(V, b, p); }
  function phase(st) { return st.hand[hi(st.side)] > 0 ? 'place' : 'move'; }
  function canFly(st, s) { const V = VARIANTS[st.v]; return V.capture && st.rules.fly && st.hand[hi(s)] === 0 && count(st, s) === 3; }

  /* ── lances: {from (-1 ao colocar), to, rem (-1 sem captura), mill, win} ── */
  function genMoves(st) {
    const V = VARIANTS[st.v], b = st.b, s = st.side, out = [];
    const push = (from, to) => {
      if (from >= 0) b[from] = 0; b[to] = s;
      const mill = closesMill(V, b, to);
      if (mill && V.capture) {
        const opp = [], free = [];
        for (let i = 0; i < V.n; i++) if (b[i] === -s) { opp.push(i); if (!st.rules.millProtect || !inMill(V, b, i)) free.push(i); }
        const pool = free.length ? free : opp;
        if (pool.length) for (const r of pool) out.push({from, to, rem: r, mill: true, win: false});
        else out.push({from, to, rem: -1, mill: true, win: false});
      } else out.push({from, to, rem: -1, mill, win: mill && !V.capture});
      b[to] = 0; if (from >= 0) b[from] = s;
    };
    if (st.hand[hi(s)] > 0) {
      // trilha de 3: o primeiro lance não pode ser no centro (senão quem começa sempre ganha)
      const first = V.id === 3 && st.hand[0] === V.pieces && st.hand[1] === V.pieces;
      for (let i = 0; i < V.n; i++) if (!b[i] && !(first && i === 4)) push(-1, i);
      return out;
    }
    const fly = canFly(st, s);
    for (let i = 0; i < V.n; i++) {
      if (b[i] !== s) continue;
      if (fly) { for (let j = 0; j < V.n; j++) if (!b[j]) push(i, j); }
      else for (const j of V.adj[i]) if (!b[j]) push(i, j);
    }
    return out;
  }
  /* aplica e devolve o que é preciso para desfazer */
  function apply(st, m) {
    const s = st.side, u = {quiet: st.quiet};
    if (m.from >= 0) st.b[m.from] = 0; else st.hand[hi(s)]--;
    st.b[m.to] = s;
    if (m.rem >= 0) st.b[m.rem] = 0;
    const placing = st.hand[0] > 0 || st.hand[1] > 0;
    st.quiet = (m.rem >= 0 || placing) ? 0 : st.quiet + 1;
    st.side = -s;
    return u;
  }
  function undo(st, m, u) {
    const s = -st.side; st.side = s; st.quiet = u.quiet;
    if (m.rem >= 0) st.b[m.rem] = -s;
    st.b[m.to] = 0;
    if (m.from >= 0) st.b[m.from] = s; else st.hand[hi(s)]++;
  }

  /* Situação para quem vai jogar. {over, winner (1/-1/0), reason}. lastMove: o lance anterior (trilha de 3). */
  const QUIET_LIMIT = 60;
  function status(st, lastMove) {
    const V = VARIANTS[st.v], s = st.side;
    if (lastMove && lastMove.win) return {over: true, winner: -s, reason: 'linha'};
    if (V.capture) {
      if (st.hand[hi(s)] + count(st, s) < 3) return {over: true, winner: -s, reason: 'pecas'};
    }
    const mv = genMoves(st);
    if (!mv.length) {
      let full = true; for (let i = 0; i < V.n; i++) if (!st.b[i]) { full = false; break; }
      if (full) return {over: true, winner: 0, reason: 'cheio'};
      return {over: true, winner: -s, reason: 'bloqueado'};
    }
    if (V.capture && st.quiet >= QUIET_LIMIT) return {over: true, winner: 0, reason: 'semcaptura'};
    return {over: false, winner: 0, reason: '', moves: mv};
  }

  /* pontos em que `s` fecharia um moinho no próximo lance (ameaças) */
  function threats(st, s) {
    const c = clone(st); c.side = s; const set = new Set();
    for (const m of genMoves(c)) if (m.mill) set.add(m.to);
    return [...set];
  }

  /* ── Zobrist ───────────────────────────────────────────────────── */
  let seed = 0x9e3779b9;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
  const ZP = [], ZH = [], ZS = [rnd(), rnd()];
  for (let i = 0; i < 24; i++) ZP.push([[rnd(), rnd()], [rnd(), rnd()]]);
  for (let i = 0; i < 2; i++) { ZH.push([]); for (let k = 0; k <= 12; k++) ZH[i].push([rnd(), rnd()]); }
  function hashOf(st) {
    let a = st.v * 2654435761 >>> 0, b2 = (st.rules.fly ? 1 : 0) + (st.rules.millProtect ? 2 : 0);
    for (let i = 0; i < st.b.length; i++) if (st.b[i]) { const z = ZP[i][st.b[i] === 1 ? 0 : 1]; a ^= z[0]; b2 ^= z[1]; }
    for (let k = 0; k < 2; k++) { const z = ZH[k][st.hand[k]]; a ^= z[0]; b2 ^= z[1]; }
    if (st.side === -1) { a ^= ZS[0]; b2 ^= ZS[1]; }
    return (a >>> 0) * 2097152 + ((b2 >>> 0) & 0x1fffff);
  }

  /* ── avaliação (do ponto de vista de quem joga) ────────────────── */
  const MATE = 100000;
  function evaluate(st) {
    const V = VARIANTS[st.v], b = st.b, s = st.side;
    let score = 0;
    const tot = [st.hand[0] + count(st, 1), st.hand[1] + count(st, -1)];
    const placing = st.hand[0] > 0 || st.hand[1] > 0;
    for (const side of [1, -1]) {
      const sg = side === s ? 1 : -1, my = tot[hi(side)];
      if (V.capture) score += sg * my * 120;
      let open = 0, two = 0, closed = 0;
      for (const m of V.mills) {
        let mine = 0, emp = 0, th = 0;
        for (const p of m) { if (b[p] === side) mine++; else if (!b[p]) emp++; else th++; }
        if (mine === 3) closed++;
        else if (mine === 2 && emp === 1) open++;
        else if (mine === 1 && emp === 2) two++;
      }
      score += sg * (open * (placing ? 26 : 34) + two * 4 + closed * (placing ? 10 : 14));
      if (!placing && !canFly(st, side)) {
        let mob = 0, blocked = 0;
        for (let i = 0; i < V.n; i++) if (b[i] === side) { let f = 0; for (const j of V.adj[i]) if (!b[j]) f++; mob += f; if (!f) blocked++; }
        score += sg * (mob * 5 - blocked * 9);
      }
      // ponto de cruzamento (mais vizinhos) vale mais na colocação
      if (placing) for (let i = 0; i < V.n; i++) if (b[i] === side) score += sg * V.adj[i].length * 3;
    }
    return score;
  }

  /* ── busca ─────────────────────────────────────────────────────── */
  let TT = new Map(), deadline = 0, aborted = false, nodes = 0, seenPos = new Set();
  const hist = new Int32Array(24 * 25 * 25);
  const hkey = m => ((m.from + 1) * 25 + m.to) * 25 + (m.rem + 1);
  function order(ms, best) {
    for (const m of ms) {
      m._o = hist[hkey(m)] + (m.win ? 1e9 : 0) + (m.rem >= 0 ? 1e6 : 0) + (m.mill ? 5e5 : 0);
      if (best && m.from === best.from && m.to === best.to && m.rem === best.rem) m._o += 2e9;
    }
    ms.sort((a, b) => b._o - a._o);
  }
  function negamax(st, depth, alpha, beta, ply, last) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) { aborted = true; return 0; }
    const stt = status(st, last);
    if (stt.over) return stt.winner === 0 ? 0 : -(MATE - ply);
    const key = hashOf(st);
    // posição que já aconteceu (na partida ou neste caminho): repetir leva ao empate
    if (st.quiet > 0 && seenPos.has(key)) return 0;
    if (depth <= 0) return evaluate(st);
    const e = TT.get(key), a0 = alpha;
    if (e && e.d >= depth) {
      if (e.f === 0) return e.s;
      if (e.f === 1 && e.s > alpha) alpha = e.s; else if (e.f === 2 && e.s < beta) beta = e.s;
      if (alpha >= beta) return e.s;
    }
    const ms = stt.moves; order(ms, e && e.m);
    let best = -Infinity, bm = null;
    seenPos.add(key);
    for (const m of ms) {
      const u = apply(st, m);
      const sc = -negamax(st, depth - 1, -beta, -alpha, ply + 1, m);
      undo(st, m, u);
      if (aborted) return 0;
      if (sc > best) { best = sc; bm = m; }
      if (sc > alpha) alpha = sc;
      if (alpha >= beta) { hist[hkey(m)] += depth * depth; break; }
    }
    seenPos.delete(key);
    TT.set(key, {d: depth, s: best, f: best <= a0 ? 2 : best >= beta ? 1 : 0, m: bm});
    return best;
  }

  const LEVELS = {
    1: {depth: 1, time: 250, noise: 160, blunder: 0.45},
    2: {depth: 2, time: 400, noise: 80, blunder: 0.18},
    3: {depth: 4, time: 700, noise: 30, blunder: 0.03},
    4: {depth: 7, time: 1300, noise: 0, blunder: 0},
    5: {depth: 30, time: 2600, noise: 0, blunder: 0},
  };
  /** Melhor lance para quem joga. opts: {level, depth, time, noise, blunder, all, varied}. */
  function think(st0, opts) {
    opts = opts || {}; const cfg = Object.assign({}, LEVELS[opts.level || 3], opts);
    const st = clone(st0); nodes = 0; aborted = false; hist.fill(0); if (TT.size > 300000) TT = new Map();
    seenPos = new Set(opts.history || []); seenPos.add(hashOf(st));
    if (opts.history && opts.history.length) TT = new Map(); // empates por repetição dependem do histórico
    const moves = genMoves(st);
    if (!moves.length) return {move: null, score: -MATE, depth: 0, nodes: 0};
    if (moves.length === 1) return {move: moves[0], score: 0, depth: 0, nodes: 0, scores: [{m: moves[0], s: 0}]};
    deadline = Date.now() + cfg.time;
    const useAll = cfg.noise > 0 || cfg.blunder > 0 || cfg.all;
    let best = null, bestScore = 0, done = 0, scores = null;
    for (let d = 1; d <= cfg.depth; d++) {
      order(moves, best);
      let alpha = -Infinity, cb = null, cs = -Infinity; const sc = [];
      for (const m of moves) {
        const u = apply(st, m);
        const s = -negamax(st, d - 1, -Infinity, useAll ? Infinity : -alpha, 1, m);
        undo(st, m, u); if (aborted) break;
        sc.push({m, s}); if (s > cs) { cs = s; cb = m; }
        if (!useAll && s > alpha) alpha = s;
      }
      if (aborted) break;
      best = cb; bestScore = cs; done = d; scores = sc;
      if (Math.abs(bestScore) > MATE - 200) break;
    }
    if (!best) { best = moves[0]; scores = moves.map(m => ({m, s: 0})); }
    let chosen = best;
    if (useAll && scores) {
      const rs = scores.map(x => ({m: x.m, s: x.s + (cfg.noise ? (Math.random() + Math.random() + Math.random() - 1.5) * 2 * cfg.noise : 0)}));
      rs.sort((a, b) => b.s - a.s); chosen = rs[0].m;
      // nunca deixa passar uma vitória imediata nem ignora um moinho no nível 3+
      const win = scores.find(x => x.s > MATE - 200);
      if (win && (opts.level || 3) >= 2) chosen = win.m;
      else if (cfg.blunder && Math.random() < cfg.blunder) { const pool = rs.slice(0, Math.min(rs.length, 5)); chosen = pool[Math.floor(Math.random() * pool.length)].m; }
    } else if (cfg.varied && scores) {
      const near = scores.filter(x => x.s >= bestScore - cfg.varied); chosen = near[Math.floor(Math.random() * near.length)].m;
    }
    const strip = m => ({from: m.from, to: m.to, rem: m.rem, mill: m.mill, win: m.win});
    return {move: strip(chosen), score: bestScore, depth: done, nodes, scores: scores && scores.map(x => ({m: strip(x.m), s: x.s}))};
  }

  root.Trilha = {VARIANTS, DEFAULT_RULES, MATE, LEVELS, QUIET_LIMIT, newState, clone, plain, fromPlain, genMoves, apply, undo, status, threats, hashOf, evaluate, think, count, inMill, canFly, phase, name, colName, rowName, fmt};
  if (typeof module !== 'undefined') module.exports = root.Trilha;
})(typeof self !== 'undefined' ? self : this);
