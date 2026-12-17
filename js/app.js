/* TRILHA — interface, contas, partida contra o computador ou a dois, dicas e treinador. */
(function () {
  'use strict';
  const T = window.Trilha, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const LV = [
    {n: 1, name: 'Aprendiz', desc: 'Joga quase ao acaso e esquece de bloquear. Ideal para aprender.', stars: '★☆☆☆☆'},
    {n: 2, name: 'Amador', desc: 'Fecha moinhos quando vê, mas cai em armadilhas.', stars: '★★☆☆☆'},
    {n: 3, name: 'Intermediário', desc: 'Bloqueia as suas ameaças e arma as próprias.', stars: '★★★☆☆'},
    {n: 4, name: 'Avançado', desc: 'Calcula várias jogadas à frente. Exige atenção.', stars: '★★★★☆'},
    {n: 5, name: 'Mestre', desc: 'Joga no limite do tempo, quase sem erros.', stars: '★★★★★'},
  ];
  const THEMES = ['madeira', 'verde', 'azul', 'grafite'];
  const THEME_NAMES = {madeira: 'madeira', verde: 'verde', azul: 'azul', grafite: 'grafite'};
  const S = {user: null, csrf: '', google: '', prefs: {theme: 'madeira', sound: true, hints: false}};
  try { const p = JSON.parse(localStorage.getItem('tr_prefs') || 'null'); if (p) Object.assign(S.prefs, p); } catch (e) {}
  const LS = (k, d) => localStorage.getItem('tr_' + k) || d;
  let menuLevel = Number(LS('level', 2)) || 2, menuColor = LS('color', 'w'), menuVar = Number(LS('var', 9)) || 9, menuMode = LS('mode', 'ai');
  let menuRules = {fly: LS('fly', '1') === '1', millProtect: LS('protect', '1') === '1'};

  /* ── API ─────────────────────────────────────────────────────── */
  // GET com endereço único e sem cache: o service worker do site (WordPress) devolvia respostas antigas,
  // com o login e o código de segurança vencidos
  async function api(path, body, retried) {
    const get = body === undefined;
    const opt = get ? {credentials: 'same-origin', cache: 'no-store'} : {method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: {'Content-Type': 'application/json', 'X-CSRF-Token': S.csrf}, body: JSON.stringify(body)};
    const url = 'api/' + path + (get ? (path.includes('?') ? '&' : '?') + '_=' + Date.now() : '');
    try {
      const r = await fetch(url, opt); const j = await r.json().catch(() => ({}));
      // código de segurança vencido: busca um novo e tenta mais uma vez
      if (r.status === 403 && !get && !retried) { const me = await api('me.php'); if (me.csrf) { S.csrf = me.csrf; return api(path, body, true); } }
      if (!r.ok && !j.error) j.error = 'Erro ' + r.status; return j;
    } catch (e) { return {error: 'Sem conexão com o servidor.'}; }
  }
  async function loadMe() { const j = await api('me.php'); if (j.csrf) S.csrf = j.csrf; S.google = j.google_client_id || ''; S.user = j.logged ? j.user : null; if (S.user && S.user.prefs) Object.assign(S.prefs, S.user.prefs); return j; }
  function savePrefs() { try { localStorage.setItem('tr_prefs', JSON.stringify(S.prefs)); } catch (e) {} if (S.user) api('save.php', {action: 'prefs', prefs: S.prefs}); }

  /* ── tela, aviso, modal ───────────────────────────────────────── */
  function show(id) { for (const s of ['auth', 'menu', 'game']) $('#' + s).hidden = s !== id; $('#loading').hidden = true; window.scrollTo(0, 0); }
  let toastT; function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 3200); }
  function modal(html, onClose) { $('#mBody').innerHTML = html; $('#modal').hidden = false; modal.onClose = onClose || null; const f = $('#mBody').querySelector('input,button'); if (f && window.innerWidth > 700) f.focus(); }
  function closeModal() { $('#modal').hidden = true; const cb = modal.onClose; modal.onClose = null; if (cb) cb(); }
  $('#mClose').onclick = closeModal; $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  /* ── som (tudo sintetizado) ───────────────────────────────────── */
  let AC = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
  function tone(f, t0, dur, type, vol) { const a = ac(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, a.currentTime + t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur); o.connect(g); g.connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05); }
  function knock(vol) { const a = ac(); if (!a) return; const n = a.createBufferSource(), len = a.sampleRate * 0.08, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); n.buffer = b; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = a.createGain(); g.gain.value = vol || 0.5; n.connect(f); f.connect(g); g.connect(a.destination); n.start(); tone(140, 0, 0.09, 'sine', 0.25); }
  function sfx(n) { if (!S.prefs.sound) return; if (n === 'move') knock(0.5); else if (n === 'mill') { [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.28, 'triangle', 0.15)); } else if (n === 'cap') { knock(0.7); tone(220, 0.02, 0.2, 'sawtooth', 0.06); } else if (n === 'win') { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.4, 'triangle', 0.18)); } else if (n === 'lose') { [392, 330, 262].forEach((f, i) => tone(f, i * 0.2, 0.5, 'sine', 0.18)); } else if (n === 'click') tone(700, 0, 0.05, 'square', 0.05); else if (n === 'bad') tone(160, 0, 0.18, 'sawtooth', 0.1); }
  function syncTop() { $('#btnSound').textContent = S.prefs.sound ? '🔊' : '🔇'; document.body.className = 'theme-' + S.prefs.theme; }

  /* ── motor: worker com reserva ────────────────────────────────── */
  let worker = null, wid = 0; const pend = new Map();
  try { worker = new Worker('js/worker.js?v=1'); worker.onmessage = e => { const p = pend.get(e.data.id); if (p) { pend.delete(e.data.id); p(e.data); } }; worker.onerror = () => { worker = null; }; } catch (e) { worker = null; }
  function think(st, opts) {
    if (worker) return new Promise(res => { const id = ++wid; pend.set(id, res); worker.postMessage({id, st: T.plain(st), opts}); });
    return new Promise(res => setTimeout(() => { const r = T.think(st, opts); res({move: r.move, score: r.score, depth: r.depth, scores: opts && opts.wantScores ? r.scores : undefined}); }, 30));
  }

  /* ── partida ──────────────────────────────────────────────────── */
  const G = {v: 9, rules: {}, mode: 'ai', level: 2, me: 1, st: null, hist: [], log: [], over: false, busy: false, sel: null, pend: null, token: 0, hint: null, hintsUsed: false, undoUsed: false, hints: false, hashes: [], last: null, moves: [], lastMove: null, coachNote: ''};
  const els = new Map(); let ptEls = [];
  const V = () => T.VARIANTS[G.v];
  const fmt = m => T.fmt(G.v, m);
  const nm = p => T.name(G.v, p);
  const same = (a, b) => a.from === b.from && a.to === b.to && a.rem === b.rem;
  const sideName = s => (s === 1 ? 'Brancas' : 'Pretas');
  const vsAI = () => G.mode === 'ai';
  const myTurn = () => !G.over && (!vsAI() || G.st.side === G.me);

  function buildBoard() {
    const bd = $('#board'), v = V(); bd.innerHTML = ''; ptEls = [];
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 7 7'); svg.setAttribute('class', 'lines'); svg.id = 'lines';
    const P = p => v.coords[p].map(c => c + 0.5);
    const segs = new Set();
    for (const l of v.lines) for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], k = Math.min(a, b) + '-' + Math.max(a, b); if (segs.has(k)) continue; segs.add(k); const ln = document.createElementNS(ns, 'line'), [x1, y1] = P(a), [x2, y2] = P(b); ln.setAttribute('x1', x1); ln.setAttribute('y1', y1); ln.setAttribute('x2', x2); ln.setAttribute('y2', y2); ln.dataset.k = k; svg.appendChild(ln); }
    for (let p = 0; p < v.n; p++) { const c = document.createElementNS(ns, 'circle'), [x, y] = P(p); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 0.13); svg.appendChild(c); }
    bd.appendChild(svg);
    for (let p = 0; p < v.n; p++) { const d = document.createElement('div'); d.className = 'pt'; d.dataset.p = p; d.style.setProperty('--x', v.coords[p][0]); d.style.setProperty('--y', v.coords[p][1]); d.setAttribute('aria-label', nm(p)); bd.appendChild(d); ptEls[p] = d; }
    const fr = $('#frame'); let pc = $('#pieces'); if (pc) pc.remove(); pc = document.createElement('div'); pc.id = 'pieces'; pc.className = 'pieces'; fr.insertBefore(pc, $('#arrow'));
    // coordenadas nas bordas (só das colunas/linhas usadas)
    const xs = [...new Set(v.coords.map(c => c[0]))], ys = [...new Set(v.coords.map(c => c[1]))];
    $('#coords').innerHTML = xs.map(x => `<span style="left:calc(3.4% + ${(x + .5) / 7} * 93.2%);top:98.3%">${T.colName(G.v, x)}</span>`).join('') + ys.map(y => `<span style="top:calc(3.4% + ${(y + .5) / 7} * 93.2%);left:1.7%">${T.rowName(G.v, y)}</span>`).join('');
  }
  function setPos(el, p) { const [x, y] = V().coords[p]; el.style.setProperty('--x', x); el.style.setProperty('--y', y); el.dataset.p = p; }
  function mkPiece(p, s, fresh) { const el = document.createElement('div'); el.className = 'piece ' + (s === 1 ? 'w' : 'b') + (fresh ? ' new' : ''); el.innerHTML = '<div class="disc"></div>'; setPos(el, p); $('#pieces').appendChild(el); els.set(p, el); return el; }
  function syncPieces() { $('#pieces').innerHTML = ''; els.clear(); for (let p = 0; p < V().n; p++) if (G.st.b[p]) mkPiece(p, G.st.b[p]); markMills(); }
  function clearMarks() { for (const e of ptEls) if (e) e.classList.remove('tg', 'hf', 'ht', 'threat'); els.forEach(e => e.classList.remove('sel', 'can', 'rm', 'rmh')); $('#arrow').classList.remove('on'); }
  function markLast() { ptEls.forEach(e => e && e.classList.remove('last')); if (G.last) G.last.forEach(p => ptEls[p] && ptEls[p].classList.add('last')); }
  function markMills() {
    const v = V(), b = G.st.b; $$('#lines line').forEach(l => l.classList.remove('mill'));
    for (const m of v.mills) if (b[m[0]] && b[m[0]] === b[m[1]] && b[m[1]] === b[m[2]]) for (let i = 0; i < 2; i++) { const a = m[i], c = m[i + 1], k = Math.min(a, c) + '-' + Math.max(a, c), ln = $(`#lines line[data-k="${k}"]`); if (ln) ln.classList.add('mill'); }
  }

  function newGame(o) {
    Object.assign(G, {v: o.v, rules: Object.assign({}, o.rules), mode: o.mode, level: o.level, me: o.me, st: T.newState(o.v, o.rules), hist: [], log: [], over: false, busy: false, sel: null, pend: null, token: G.token + 1, hint: null, hintsUsed: !!o.hintsUsed, undoUsed: !!o.undoUsed, hints: !!o.hints, last: null, lastMove: null, coachNote: ''});
    G.hashes = [T.hashOf(G.st)];
    buildBoard(); syncPieces(); renderMoves(); updateBars();
    $('#optHintsGame').checked = G.hints; $('#coachCard').hidden = !G.hints; $('#coachText').innerHTML = '';
    $('#btnDraw').hidden = !vsAI();
    show('game'); markLast();
  }
  function restoreGame(sv) {
    newGame({v: sv.v, rules: {fly: !!sv.fly, millProtect: !!sv.protect}, mode: sv.mode === '2p' ? '2p' : 'ai', level: sv.level, me: sv.color === 'b' ? -1 : 1, hints: sv.hints, hintsUsed: sv.hints_used, undoUsed: sv.undo_used});
    for (const a of sv.moves) { const m = T.genMoves(G.st).find(x => x.from === a[0] && x.to === a[1] && x.rem === a[2]); if (!m) break; applyLogic(m); }
    syncPieces(); renderMoves(); updateBars(); markLast();
  }
  function applyLogic(m) {
    G.hist.push({st: T.clone(G.st), last: G.last, lastMove: G.lastMove, hashes: G.hashes.length});
    G.log.push({t: fmt(m), a: [m.from, m.to, m.rem], side: G.st.side, mill: m.mill});
    T.apply(G.st, m); G.last = m.from >= 0 ? [m.from, m.to] : [m.to]; G.lastMove = m; G.hashes.push(T.hashOf(G.st));
  }
  async function doMove(m) {
    // havia uma prévia do moinho (peça já desenhada no destino): volta antes de animar
    if (G.pendEl) { const {el, from, to} = G.pendEl; G.pendEl = null; els.delete(to); if (from >= 0) { el.style.transition = 'none'; setPos(el, from); els.set(from, el); void el.offsetWidth; el.style.transition = ''; } else el.remove(); }
    G.busy = true; clearMarks(); G.hint = null; const my = G.token, side = G.st.side;
    let el = m.from >= 0 ? els.get(m.from) : null;
    if (m.from >= 0 && el) { els.delete(m.from); el.style.zIndex = 5; setPos(el, m.to); sfx('move'); await sleep(280); if (G.token !== my) return; el.style.zIndex = ''; }
    else { el = mkPiece(m.to, side, true); sfx('move'); await sleep(200); if (G.token !== my) return; }
    els.set(m.to, el);
    if (m.mill) { el.classList.add('mill'); const b2 = Int8Array.from(G.st.b); if (m.from >= 0) b2[m.from] = 0; b2[m.to] = side; markMillsOn(b2); sfx('mill'); await sleep(m.rem >= 0 ? 380 : 150); if (G.token !== my) return; }
    if (m.rem >= 0) { const ce = els.get(m.rem); els.delete(m.rem); if (ce) { ce.classList.add('gone'); setTimeout(() => ce.remove(), 340); } sfx('cap'); }
    applyLogic(m); markMills(); markLast(); renderMoves(); updateBars(); G.busy = false; persist(); afterMove();
  }
  function markMillsOn(b) { const keep = G.st.b; G.st.b = b; markMills(); G.st.b = keep; }

  function updateBars() {
    const st = G.st, v = V(), hand = s => st.hand[s === 1 ? 0 : 1], onb = s => T.count(st, s), lost = s => v.pieces - hand(s) - onb(s);
    const pcs = (s) => { const c = s === 1 ? 'w' : 'b'; return `<span class="hand">${hand(s) ? `<small>na mão</small>${`<i class="${c}"></i>`.repeat(hand(s))}` : ''}${lost(s) ? `<small>${hand(s) ? '' : ''}perdidas</small>${`<i class="${c} x"></i>`.repeat(lost(s))}` : ''}</span>`; };
    const top = vsAI() ? -G.me : -1, bot = vsAI() ? G.me : 1;
    const lv = LV[G.level - 1];
    const label = s => (vsAI() ? (s === G.me ? esc(S.user ? S.user.name : 'Você') : 'Computador') : 'Jogador ' + (s === 1 ? '1' : '2'));
    const sub = s => (vsAI() && s !== G.me ? `Nível ${lv.n} · ${lv.name}` : sideName(s)) + (T.canFly(st, s) ? ' · <b style="color:var(--gold)">voando</b>' : '');
    const av = s => (vsAI() ? (s === G.me ? '🙂' : '💻') : (s === 1 ? '⚪' : '⚫'));
    $('#barOpp').innerHTML = `<div class="av">${av(top)}</div><div class="nm">${label(top)}<small>${sub(top)}</small></div>${pcs(top)}`;
    $('#barMe').innerHTML = `<div class="av">${av(bot)}</div><div class="nm">${label(bot)}<small>${sub(bot)}</small></div>${pcs(bot)}`;
    $('#barOpp').classList.toggle('active', !G.over && st.side === top); $('#barMe').classList.toggle('active', !G.over && st.side === bot);
  }
  function renderMoves() {
    const ol = $('#moveList'); let h = ''; for (let i = 0; i < G.log.length; i += 2) h += `<li><span class="no">${i / 2 + 1}.</span><span class="mv${i === G.log.length - 1 ? ' cur' : ''}">${esc(G.log[i].t)}</span><span class="mv${i + 1 === G.log.length - 1 ? ' cur' : ''}">${G.log[i + 1] ? esc(G.log[i + 1].t) : ''}</span></li>`;
    ol.innerHTML = h; const mv = $('.moves'); mv.scrollTop = mv.scrollHeight;
  }
  function setTurn(html, me) { $('#turnText').innerHTML = html; $('#turnCard').classList.toggle('me', !!me); }
  function phaseText(s) {
    const st = G.st; if (st.hand[s === 1 ? 0 : 1] > 0) return `Fase 1: colocar peças (${st.hand[s === 1 ? 0 : 1]} na mão)`;
    if (T.canFly(st, s)) return 'Fase 3: voar (pode ir a qualquer ponto vazio)';
    return 'Fase 2: mover para um ponto vizinho';
  }

  async function afterMove() {
    if (G.over) return;
    const stt = T.status(G.st, G.lastMove);
    if (stt.over) return gameOver(stt);
    const h = G.hashes[G.hashes.length - 1]; if (G.st.quiet > 0 && G.hashes.filter(x => x === h).length >= 3) return finishFor(0, 'A mesma posição se repetiu 3 vezes.');
    G.moves = stt.moves;
    if (myTurn()) humanTurn(); else aiTurn();
  }
  function gameOver(stt) {
    const w = stt.winner;
    const reasons = {
      linha: 'fez uma linha de 3', pecas: 'deixou o adversário com menos de 3 peças', bloqueado: 'bloqueou todas as peças do adversário',
      cheio: 'O tabuleiro ficou cheio sem nenhum moinho.', semcaptura: `${T.QUIET_LIMIT / 2} lances seguidos sem retirar peças.`,
    };
    if (!w) return finishFor(0, reasons[stt.reason] || 'Empate.');
    const who = vsAI() ? (w === G.me ? 'Você' : 'O computador') : (w === 1 ? 'Jogador 1 (brancas)' : 'Jogador 2 (pretas)');
    finishFor(w, `${who} ${reasons[stt.reason]}.`);
  }
  function humanTurn() {
    G.busy = false; G.sel = null; G.pend = null; const s = G.st.side;
    const who = vsAI() ? '<b>Sua vez</b>' : `<b>Vez do jogador ${s === 1 ? '1' : '2'}</b>`;
    const placing = G.st.hand[s === 1 ? 0 : 1] > 0;
    setTurn(`${who} (${sideName(s).toLowerCase()})<small>${placing ? 'Toque em um ponto vazio para colocar uma peça.' : 'Toque em uma peça sua e depois no ponto de destino.'}</small><span class="phase">${phaseText(s)}</span>`, true);
    showThreats();
    if (G.hints) requestHint();
  }
  function showThreats() { // pontos onde o adversário fecharia moinho: aviso "!" (com dicas ligadas)
    if (!G.hints) return; const s = G.st.side; T.threats(G.st, -s).forEach(p => { if (!G.st.b[p] && ptEls[p]) ptEls[p].classList.add('threat'); });
  }
  async function aiTurn() {
    G.busy = true; const my = G.token, lv = LV[G.level - 1];
    setTurn(`<b>Computador</b> está jogando…<small>Nível ${lv.n} · ${lv.name}</small><span class="phase">${phaseText(G.st.side)}</span>`, false); $('#thinking').hidden = false;
    const t0 = performance.now(), r = await think(G.st, {level: G.level, history: G.hashes.slice(0, -1), varied: (G.level >= 3 && G.log.length < 6) ? 10 : 0});
    await sleep(Math.max(0, 520 - (performance.now() - t0))); $('#thinking').hidden = true; if (G.token !== my || G.over) return;
    if (!r.move) return afterMove();
    const m = G.moves.find(x => same(x, r.move)) || r.move;
    await doMove(m);
  }

  /* ── entrada do jogador ───────────────────────────────────────── */
  $('#frame').addEventListener('click', e => { const t = e.target.closest('.piece') || e.target.closest('.pt'); if (!t) return; onPoint(Number(t.dataset.p)); });
  function onPoint(p) {
    if (G.over || G.busy || !myTurn() || !G.moves.length) return;
    const st = G.st, s = st.side;
    // escolhendo qual peça retirar
    if (G.pend) {
      const m = G.pend.find(x => x.rem === p);
      if (!m) { if (st.b[p] === -s) { toast('Essa peça está protegida em um moinho. Escolha outra.', true); sfx('bad'); } else toast('Escolha uma peça do adversário para retirar.', true); return; }
      G.pend = null; coachAfter(m); return doMove(m);
    }
    const placing = st.hand[s === 1 ? 0 : 1] > 0;
    let cands = null;
    if (placing) { if (st.b[p]) { if (st.b[p] === s) toast('Ainda é a fase de colocar: toque num ponto vazio.', true); return; } cands = G.moves.filter(m => m.to === p); if (!cands.length) { toast(G.v === 3 ? 'No primeiro lance não vale o centro.' : 'Não é possível colocar aí.', true); sfx('bad'); return; } }
    else if (st.b[p] === s) { const c = G.moves.filter(m => m.from === p); if (!c.length) { toast('Essa peça está bloqueada.', true); sfx('bad'); return; } clearMarks(); G.sel = p; els.get(p).classList.add('sel'); new Set(c.map(m => m.to)).forEach(t => ptEls[t].classList.add('tg')); showThreats(); sfx('click'); return; }
    else if (G.sel !== null && !st.b[p]) { cands = G.moves.filter(m => m.from === G.sel && m.to === p); if (!cands.length) { toast(T.canFly(st, s) ? 'Escolha um ponto vazio.' : 'Só dá para mover a um ponto vizinho vazio, seguindo as linhas.', true); sfx('bad'); return; } }
    else { if (st.b[p] === -s) toast('Essa peça é do adversário.', true); return; }
    G.sel = null;
    if (cands.length === 1) { coachAfter(cands[0]); return doMove(cands[0]); }
    // fechou moinho: escolher a peça a retirar
    clearMarks(); G.pend = cands;
    const preview = cands[0]; const b2 = Int8Array.from(st.b); if (preview.from >= 0) b2[preview.from] = 0; b2[preview.to] = s;
    let el = preview.from >= 0 ? els.get(preview.from) : null;
    if (el) { setPos(el, preview.to); els.delete(preview.from); els.set(preview.to, el); } else { el = mkPiece(preview.to, s, true); }
    G.pendEl = {el, from: preview.from, to: preview.to};
    markMillsOn(b2); sfx('mill');
    cands.forEach(m => { const e = els.get(m.rem); if (e) e.classList.add('rm'); });
    setTurn(`<b>Moinho!</b><small>Toque numa peça ${s === 1 ? 'preta' : 'branca'} para retirar.</small><span class="phase">${phaseText(s)}</span>`, true);
    if (G.hint && G.hint.move && G.hint.move.to === preview.to && G.hint.move.from === preview.from && G.hint.move.rem >= 0) { const e = els.get(G.hint.move.rem); if (e) e.classList.add('rmh'); }
  }

  /* ── dicas e treinador ────────────────────────────────────────── */
  async function requestHint(force) {
    if (!G.hints && !force) return; const my = G.token; $('#coachCard').hidden = false;
    $('#coachText').innerHTML = (G.coachNote || '') + '<p class="sub">Analisando a posição…</p>';
    const r = await think(G.st, {level: 4, depth: 8, time: 1000, all: true, noise: 0, blunder: 0, wantScores: true, history: G.hashes.slice(0, -1)});
    if (G.token !== my || !myTurn() || !r.move) return;
    G.hint = r; G.hintsUsed = true; showHint(r);
  }
  function showHint(r) {
    if (G.pend) return; clearMarks(); showThreats(); const m = r.move, v = V();
    if (m.from >= 0) { ptEls[m.from].classList.add('hf'); ptEls[m.to].classList.add('ht'); const P = p => (v.coords[p][0] + 0.5) + ',' + (v.coords[p][1] + 0.5); $('#arrowLine').setAttribute('points', P(m.from) + ' ' + P(m.to)); $('#arrow').classList.add('on'); }
    else ptEls[m.to].classList.add('ht');
    if (m.rem >= 0) { const e = els.get(m.rem); if (e) e.classList.add('rmh'); }
    $('#coachText').innerHTML = (G.coachNote || '') + `<p><span class="tag good">Dica</span><b>${esc(fmt(m))}</b></p><p>${explain(m, r)}</p>`;
  }
  function explain(m, r) {
    const st = G.st, s = st.side, parts = [], v = V();
    if (G.moves.length === 1) return 'É a única jogada possível.';
    if (m.win) return 'Fecha uma <b>linha de 3</b> e vence a partida!';
    if (m.mill) parts.push(m.rem >= 0 ? `Fecha um <b>moinho</b> e retira a peça de ${nm(m.rem)}.` : 'Fecha um <b>moinho</b>.');
    const oppThreats = T.threats(st, -s);
    if (oppThreats.includes(m.to) && !m.mill) parts.push(`<b>Bloqueia</b> o moinho que o adversário fecharia em ${nm(m.to)}.`);
    else if (m.rem >= 0) { const c = T.clone(st); T.apply(c, m); const left = T.threats(c, -s); if (oppThreats.length && left.length < oppThreats.length) parts.push('A peça retirada desmancha uma ameaça do adversário.'); }
    const c = T.clone(st); T.apply(c, m); const mine = T.threats(c, s);
    if (mine.length >= 2) parts.push(`Cria <b>duas ameaças</b> de moinho (${mine.map(nm).join(' e ')}): o adversário só consegue bloquear uma.`);
    else if (mine.length === 1 && !m.mill) parts.push(`Arma um moinho em ${nm(mine[0])} para o próximo lance.`);
    if (m.mill && m.from >= 0) { const back = v.adj[m.to].includes(m.from); if (back) parts.push('Dica de mestre: com o <b>vai e vem</b>, a peça pode sair e voltar para fechar o moinho de novo.'); }
    if (st.hand[s === 1 ? 0 : 1] > 0 && !m.mill && v.adj[m.to].length >= 4) parts.push('Ocupa um <b>cruzamento</b>: pontos com 4 vizinhos dão mais opções de moinho e de movimento.');
    if (r.score >= T.MATE - 200) parts.push('A análise encontrou uma <b>vitória forçada</b>.');
    else if (r.score <= -(T.MATE - 200)) parts.push('A posição está perdida contra o jogo perfeito; este é o lance que mais resiste.');
    else if (r.score >= 200) parts.push('A análise indica <b>vantagem</b> nessa linha.');
    else if (r.score <= -200) parts.push('A posição está difícil; este é o lance que mais resiste.');
    return parts.join(' ') || 'É o lance que a análise considera mais forte neste momento.';
  }
  function coachAfter(m) {
    if (!G.hints || !G.hint || !G.hint.scores) { G.coachNote = ''; return; }
    const sc = G.hint.scores, best = sc.reduce((a, b) => (b.s > a.s ? b : a), sc[0]), played = sc.find(x => same(x.m, m)); if (!played) { G.coachNote = ''; return; }
    const d = best.s - played.s; let tag, txt;
    if (d <= 8) { tag = '<span class="tag good">Melhor lance!</span>'; txt = 'Você achou a melhor jogada.'; }
    else if (d <= 60) { tag = '<span class="tag good">Boa jogada</span>'; txt = `Quase perfeita. A análise preferia <b>${esc(fmt(best.m))}</b>.`; }
    else if (d <= 160) { tag = '<span class="tag mid">Imprecisão</span>'; txt = `Havia algo melhor: <b>${esc(fmt(best.m))}</b>.`; }
    else { tag = '<span class="tag bad">Erro</span>'; txt = `Esse lance dá vantagem ao adversário. O melhor era <b>${esc(fmt(best.m))}</b>.`; }
    G.coachNote = `<p>${tag}<b>${esc(fmt(m))}</b></p><p>${txt}</p><hr style="border:0;border-top:1px solid var(--line);margin:8px 0">`;
    $('#coachText').innerHTML = G.coachNote + (vsAI() ? '<p class="sub">Aguarde a resposta do computador…</p>' : '');
  }

  /* ── fim de jogo ──────────────────────────────────────────────── */
  async function finishFor(winner, reason) {
    if (G.over) return; G.over = true; G.busy = false; G.token++; clearMarks(); $('#thinking').hidden = true; updateBars();
    let title, icon, result;
    if (vsAI()) { result = winner === 0 ? 'draw' : winner === G.me ? 'win' : 'loss'; title = {win: 'Vitória!', loss: 'Derrota', draw: 'Empate'}[result]; icon = {win: '🏆', loss: '😔', draw: '🤝'}[result]; }
    else { result = 'draw'; title = winner === 0 ? 'Empate' : `Jogador ${winner === 1 ? '1' : '2'} venceu!`; icon = winner === 0 ? '🤝' : '🏆'; }
    setTurn(`<b>${title}</b><small>${esc(reason)}</small>`, false);
    sfx(vsAI() ? (result === 'win' ? 'win' : result === 'loss' ? 'lose' : 'click') : 'win');
    let pts = 0, extra = '';
    if (S.user && vsAI()) { const r = await api('save.php', {action: 'result', v: G.v, level: G.level, result, plies: G.log.length, hints: G.hintsUsed, undo: G.undoUsed}); if (r.ok) { pts = r.points; S.user.stats = r.stats; S.user.game = null; } else if (r.error && r.error !== 'Resultado repetido.') extra = `<p class="tiny">${esc(r.error)}</p>`; }
    else if (S.user) { api('save.php', {action: 'clear'}); S.user.game = null; }
    const assisted = G.hintsUsed || G.undoUsed;
    modal(`<div class="res"><div class="big">${icon}</div><h2>${title}</h2><p>${esc(reason)}</p>${pts ? `<div class="pts">+${pts} ponto${pts > 1 ? 's' : ''}${assisted ? ' (com ajuda: metade)' : ''}</div>` : ''}${extra}<p class="sub">${esc(V().name)}${vsAI() ? ` · nível ${G.level} · ${LV[G.level - 1].name}` : ' · 2 jogadores'} · ${G.log.length} lances</p>
      <div class="row"><button class="btn primary" id="rAgain" type="button">Jogar de novo</button><button class="btn" id="rMenu" type="button">Menu</button></div></div>`, null);
    $('#rAgain').onclick = () => { closeModal(); newGame({v: G.v, rules: G.rules, mode: G.mode, level: G.level, me: G.me, hints: G.hints}); afterMove(); };
    $('#rMenu').onclick = () => { closeModal(); goMenu(); };
  }
  let saveT = null;
  function persist() { if (!S.user || G.over) return; clearTimeout(saveT); saveT = setTimeout(() => { const g = {v: G.v, fly: G.rules.fly, protect: G.rules.millProtect, mode: G.mode, level: G.level, color: G.me === -1 ? 'b' : 'w', hints: G.hints, hints_used: G.hintsUsed, undo_used: G.undoUsed, moves: G.log.map(x => x.a)}; S.user.game = g; api('save.php', {action: 'save', game: g}); }, 350); }

  /* ── controles da partida ─────────────────────────────────────── */
  $('#btnUndo').onclick = () => {
    if (G.over) return; if (G.pend) { G.pend = null; clearMarks(); syncPieces(); humanTurn(); return; }
    let i = -1;
    if (vsAI()) { for (let k = G.hist.length - 1; k >= 0; k--) if (G.hist[k].st.side === G.me) { i = k; break; } }
    else i = G.hist.length - 1;
    if (i < 0) return toast('Ainda não há lance para desfazer.', true);
    G.token++; const h = G.hist[i]; G.st = T.clone(h.st); G.last = h.last; G.lastMove = h.lastMove; G.hashes.length = h.hashes; G.hist.length = i; G.log.length = i; if (vsAI()) G.undoUsed = true; G.hint = null; G.coachNote = '';
    $('#thinking').hidden = true; syncPieces(); markLast(); renderMoves(); updateBars(); clearMarks(); G.busy = false; persist(); G.moves = T.genMoves(G.st); humanTurn();
    if (vsAI()) toast('Lance desfeito. (Partidas com desfazer valem metade dos pontos.)');
  };
  $('#btnHintNow').onclick = () => { if (G.over || !myTurn()) return toast('Aguarde a sua vez.', true); G.hint ? showHint(G.hint) : requestHint(true); };
  $('#optHintsGame').onchange = e => { G.hints = e.target.checked; S.prefs.hints = G.hints; savePrefs(); $('#coachCard').hidden = !G.hints; if (!G.hints) { clearMarks(); G.hint = null; $('#coachText').innerHTML = ''; } else if (myTurn() && !G.busy) { showThreats(); requestHint(); } persist(); };
  $('#btnDraw').onclick = async () => {
    if (G.over || !myTurn()) return toast('Proponha o empate na sua vez.', true); if (G.log.length < 24) return toast('É cedo para propor empate (jogue pelo menos 12 lances).', true);
    toast('Propondo empate…'); const r = await think(G.st, {level: 4, depth: 6, time: 600, noise: 0, blunder: 0}); const aiScore = -r.score;
    if (aiScore <= 40) finishFor(0, 'O computador aceitou o empate.'); else toast('O computador recusou o empate.', true);
  };
  $('#btnResign').onclick = () => { if (G.over) return; modal('<h2>Desistir da partida?</h2><p>' + (vsAI() ? 'Conta como derrota.' : 'A vitória vai para o outro jogador.') + '</p><div class="row"><button class="btn danger" id="yRes" type="button">Desistir</button><button class="btn" id="nRes" type="button">Continuar jogando</button></div>'); $('#nRes').onclick = closeModal; $('#yRes').onclick = () => { closeModal(); const loser = vsAI() ? G.me : G.st.side; finishFor(-loser, vsAI() ? 'Você desistiu.' : `O jogador ${loser === 1 ? '1' : '2'} desistiu.`); }; };
  $('#btnMenu').onclick = () => { if (!G.over && G.log.length) { modal('<h2>Voltar ao menu?</h2><p>A partida fica salva e você poderá continuar depois.</p><div class="row"><button class="btn primary" id="yMenu" type="button">Ir ao menu</button><button class="btn" id="nMenu" type="button">Ficar</button></div>'); $('#nMenu').onclick = closeModal; $('#yMenu').onclick = () => { closeModal(); G.token++; goMenu(); }; } else { G.token++; goMenu(); } };

  /* ── menu ─────────────────────────────────────────────────────── */
  function renderLevels() {
    $('#levels').innerHTML = LV.map(l => `<button type="button" class="lvl${l.n === menuLevel ? ' on' : ''}" data-l="${l.n}"><span class="n">${l.n}</span><span><b>${l.name}</b><small>${l.desc}</small></span><span class="st">${l.stars}</span></button>`).join('');
    $$('.lvl').forEach(b => b.onclick = () => { menuLevel = Number(b.dataset.l); localStorage.setItem('tr_level', menuLevel); renderLevels(); sfx('click'); });
  }
  function renderStats() {
    const s = (S.user && S.user.stats) || {games: 0, wins: 0, losses: 0, draws: 0, points: 0, best_streak: 0, by_level: {}};
    const rows = LV.map(l => { const x = (s.by_level && s.by_level[l.n]) || {w: 0, l: 0, d: 0}, t = x.w + x.l + x.d || 1; return `<div class="bar"><span>${l.n} · ${l.name}</span><span class="t"><i class="w" style="width:${x.w / t * 100}%"></i><i class="d" style="width:${x.d / t * 100}%"></i><i class="l" style="width:${x.l / t * 100}%"></i></span><span>${x.w}-${x.d}-${x.l}</span></div>`; }).join('');
    $('#statsCard').innerHTML = `<h2>Seu desempenho</h2><div class="kpi"><div><b>${s.points}</b><span>Pontos</span></div><div><b>${s.wins}</b><span>Vitórias</span></div><div><b>${s.best_streak}</b><span>Melhor sequência</span></div></div><h3>Contra o computador, por nível (V-E-D)</h3><div class="bars">${rows}</div><div class="row" style="margin-top:14px"><button class="btn" id="stRank" type="button">🏆 Ver ranking</button><button class="btn ghost" id="stHelp" type="button">📖 Regras</button></div><p class="tiny">Vitória vale 10 pontos × nível (na trilha de 3, metade). Com dicas ou desfazer, vale metade.</p>`;
    $('#stRank').onclick = showRanking; $('#stHelp').onclick = showHelp;
  }
  function syncMenu() {
    $$('#varSeg button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === menuVar));
    $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === menuMode));
    $$('#colorSeg button').forEach(b => b.classList.toggle('on', b.dataset.c === menuColor));
    $('#aiOpts').hidden = menuMode !== 'ai'; $('#rulesBox').hidden = menuVar === 3;
    $('#optFly').checked = menuRules.fly; $('#optProtect').checked = menuRules.millProtect;
  }
  function goMenu() {
    renderLevels(); renderStats(); syncMenu(); $('#optHints').checked = !!S.prefs.hints;
    const r = $('#btnResume'), g = S.user && S.user.game;
    if (g && g.moves) { r.hidden = false; r.textContent = `↻ Continuar partida (${T.VARIANTS[g.v] ? T.VARIANTS[g.v].name : 'trilha'} · ${g.mode === '2p' ? '2 jogadores' : 'nível ' + g.level} · ${g.moves.length} lances)`; } else r.hidden = true;
    show('menu');
  }
  $$('#varSeg button').forEach(b => b.onclick = () => { menuVar = Number(b.dataset.v); localStorage.setItem('tr_var', menuVar); syncMenu(); sfx('click'); });
  $$('#modeSeg button').forEach(b => b.onclick = () => { menuMode = b.dataset.m; localStorage.setItem('tr_mode', menuMode); syncMenu(); sfx('click'); });
  $$('#colorSeg button').forEach(b => b.onclick = () => { menuColor = b.dataset.c; localStorage.setItem('tr_color', menuColor); syncMenu(); sfx('click'); });
  $('#optFly').onchange = e => { menuRules.fly = e.target.checked; localStorage.setItem('tr_fly', e.target.checked ? '1' : '0'); };
  $('#optProtect').onchange = e => { menuRules.millProtect = e.target.checked; localStorage.setItem('tr_protect', e.target.checked ? '1' : '0'); };
  $('#btnStart').onclick = () => {
    ac(); const c = menuColor === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : menuColor, hints = $('#optHints').checked; S.prefs.hints = hints; savePrefs();
    if (S.user) api('save.php', {action: 'clear'});
    newGame({v: menuVar, rules: menuVar === 3 ? {fly: false, millProtect: true} : menuRules, mode: menuMode, level: menuLevel, me: menuMode === 'ai' && c === 'b' ? -1 : 1, hints}); afterMove();
  };
  $('#btnResume').onclick = () => { ac(); restoreGame(S.user.game); afterMove(); };

  /* ── ranking, regras, usuário, tema, som ──────────────────────── */
  async function showRanking() {
    modal('<h2>🏆 Ranking</h2><p class="sub">Carregando…</p>'); const j = await api('ranking.php'); const me = S.user ? S.user.name : '';
    const rows = (j.ranking || []).map((r, i) => `<tr class="${r.name === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.points}</td><td>${r.wins}/${r.games}</td></tr>`).join('');
    $('#mBody').innerHTML = `<h2>🏆 Ranking</h2>${rows ? `<table class="rk"><thead><tr><th>#</th><th>Jogador</th><th>Pontos</th><th>V/Jogos</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="sub">Ninguém pontuou ainda. Seja o primeiro!</p>'}`;
  }
  function showHelp() {
    modal(`<h2>📖 Regras da trilha</h2>
      <p>Também chamada de <b>moinho</b>. Cada jogador tenta formar <b>moinhos</b>: 3 peças suas em linha reta, sobre uma mesma linha do tabuleiro.</p>
      <h3>Trilha de 9 (clássica)</h3><ul>
      <li>Cada jogador tem 9 peças. As <b>brancas começam</b>.</li>
      <li><b>Fase 1, colocar:</b> na sua vez, coloque uma peça num ponto vazio.</li>
      <li><b>Fase 2, mover:</b> com todas as peças no tabuleiro, mova uma peça para um ponto <b>vizinho</b> vazio, seguindo as linhas.</li>
      <li><b>Fase 3, voar:</b> quem fica com só 3 peças pode mover para <b>qualquer</b> ponto vazio (regra que pode ser desligada).</li>
      <li>Ao formar um moinho, você <b>retira uma peça</b> do adversário. Peças que estão em moinho ficam protegidas, a não ser que todas estejam em moinho (regra que pode ser desligada).</li>
      <li><b>Vence</b> quem deixar o adversário com menos de 3 peças ou sem nenhum movimento possível.</li>
      <li><b>Empate:</b> mesma posição 3 vezes, ${T.QUIET_LIMIT / 2} lances de cada lado sem retirar peças, ou acordo.</li></ul>
      <h3>Trilha de 12</h3><ul><li>Igual à de 9, com 12 peças e <b>diagonais</b> ligando os cantos dos quadrados (que também formam moinho). Se o tabuleiro encher na fase de colocar, é empate.</li></ul>
      <h3>Trilha de 3</h3><ul><li>Tabuleiro 3×3 com diagonais, 3 peças para cada um. Coloque as peças e depois mova para pontos vizinhos. Quem fizer <b>uma linha de 3 vence</b>. No primeiro lance não vale o centro.</li></ul>
      <h3>Como usar o treinador</h3><ul><li><b>Dicas</b>: mostram o melhor lance (contorno azul), explicam por quê, avaliam o seu lance e marcam com <b>!</b> onde o adversário ameaça fechar moinho.</li><li><b>Desfazer</b> volta o seu último lance. Com dicas ou desfazer, a vitória vale metade dos pontos.</li></ul>`);
  }
  $('#btnHelp').onclick = showHelp; $('#btnRank').onclick = showRanking;
  $('#btnSound').onclick = () => { S.prefs.sound = !S.prefs.sound; syncTop(); savePrefs(); if (S.prefs.sound) { ac(); sfx('click'); } };
  $('#btnTheme').onclick = () => { S.prefs.theme = THEMES[(THEMES.indexOf(S.prefs.theme) + 1) % THEMES.length]; syncTop(); savePrefs(); toast('Tema: ' + THEME_NAMES[S.prefs.theme]); };
  $('#btnUser').onclick = () => { const s = S.user.stats; modal(`<h2>${esc(S.user.name)}</h2><p class="sub">${esc(S.user.email)}${S.user.via === 'google' ? ' · conta Google' : ''}</p><div class="kpi"><div><b>${s.points}</b><span>Pontos</span></div><div><b>${s.games}</b><span>Partidas</span></div><div><b>${s.wins}</b><span>Vitórias</span></div></div><div class="row"><button class="btn danger" id="doOut" type="button">Sair da conta</button><button class="btn" id="noOut" type="button">Fechar</button></div>`); $('#noOut').onclick = closeModal; $('#doOut').onclick = async () => { const j = await api('logout.php', {}); if (j.csrf) S.csrf = j.csrf; S.user = null; closeModal(); G.token++; enterAuth(); }; };

  /* ── cadastro / login ─────────────────────────────────────────── */
  let regMode = false;
  function setMode(reg) { regMode = reg; $('#tabLogin').classList.toggle('on', !reg); $('#tabReg').classList.toggle('on', reg); $('#lblName').hidden = !reg; $('#authGo').textContent = reg ? 'Criar conta' : 'Entrar'; $('#fPass').autocomplete = reg ? 'new-password' : 'current-password'; $('#authErr').hidden = true; }
  $('#tabLogin').onclick = () => setMode(false); $('#tabReg').onclick = () => setMode(true);
  $('#pwEye').onclick = () => { const f = $('#fPass'); f.type = f.type === 'password' ? 'text' : 'password'; };
  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault(); const err = $('#authErr'); err.hidden = true; const btn = $('#authGo'); btn.disabled = true;
    const email = $('#fEmail').value.trim(), password = $('#fPass').value, name = $('#fName').value.trim();
    const j = await api(regMode ? 'register.php' : 'login.php', regMode ? {name, email, password} : {email, password}); btn.disabled = false;
    if (j.error) { err.textContent = j.error; err.hidden = false; return; }
    await afterLogin();
  });
  async function afterLogin() { await loadMe(); if (!S.user) return enterAuth(); syncTop(); $('#btnUser').hidden = false; $('#btnUser').innerHTML = '👤<span class="unm"> ' + esc(S.user.name.split(' ')[0]) + '</span>'; goMenu(); }
  function enterAuth() { $('#btnUser').hidden = true; show('auth'); setMode(false); initGoogle(); }
  let gLoaded = false;
  function initGoogle() {
    if (!S.google) return; const go = () => { try { window.google.accounts.id.initialize({client_id: S.google, callback: async resp => { const j = await api('google.php', {credential: resp.credential}); if (j.error) { $('#authErr').textContent = j.error; $('#authErr').hidden = false; return; } await afterLogin(); }, auto_select: false}); $('#googleBtn').innerHTML = ''; window.google.accounts.id.renderButton($('#googleBtn'), {theme: 'filled_black', size: 'large', text: 'continue_with', shape: 'pill', locale: 'pt-BR', width: 300}); $('#googleBox').hidden = false; } catch (e) {} };
    if (window.google && window.google.accounts) return go(); if (gLoaded) return; gLoaded = true; const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true; s.onload = go; document.head.appendChild(s);
  }

  /* ── início ───────────────────────────────────────────────────── */
  (async function boot() {
    syncTop(); const j = await loadMe(); syncTop();
    if (j.error) { $('#loading').innerHTML = esc(j.error); return; }
    if (S.user) { $('#btnUser').hidden = false; $('#btnUser').innerHTML = '👤<span class="unm"> ' + esc(S.user.name.split(' ')[0]) + '</span>'; goMenu(); } else enterAuth();
  })();
  window.__trilha = {G, T, S, afterMove, syncPieces: () => syncPieces()};   // depuração
})();
