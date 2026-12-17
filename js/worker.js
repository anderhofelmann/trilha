/* Web Worker: o computador pensa sem travar a tela. */
importScripts('engine.js?v=1');
self.onmessage = (e) => {
  const {id, st, opts} = e.data;
  try { const r = Trilha.think(Trilha.fromPlain(st), opts); self.postMessage({id, move: r.move, score: r.score, depth: r.depth, nodes: r.nodes, scores: opts && opts.wantScores ? r.scores : undefined}); }
  catch (err) { self.postMessage({id, error: String(err && err.message || err)}); }
};
