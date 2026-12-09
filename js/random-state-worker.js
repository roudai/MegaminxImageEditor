// ランダムステートのスクランブルを作る Web Worker（js/random-state.js から使う）。仕様: reference/PRACTICE_SPEC.md「通し」
// ソルバーは trangium さんの Megaminx solver（vendor/megaminx-solver。MIT）の「F2/BL2/BR2 を避ける」版（solver_h18）。
// ランダムな状態（randomstate.js）を解き、その解の逆（inverse）をスクランブルとして返す。
//   受け取る：{ type: 'make', id }
//   返す：    { type: 'ready' }（ソルバーを読み込んだ）、{ type: 'scramble', id, moves }（moves は空白区切り。x2 を含む）、
//             { type: 'error', id, message }
// ソルバーは 1 つの状態に約 0.35 秒（Node。ビーム幅 1024）。メモリは 200 MB ほど使うので、ランダムを選んでいるときだけ動かす（js/random-state.js）
/* global importScripts, createSolverH18, randomState */
'use strict';

const VERSION = 'bb7848b'; // vendor/megaminx-solver のファイルを差し替えたら変える（キャッシュの古いファイルと混ざらないように）
const BASE = new URL('../vendor/megaminx-solver/', self.location.href).href;
const BEAM = 1024;

importScripts(BASE + 'solver_h18.js?v=' + VERSION, BASE + 'randomstate.js?v=' + VERSION);

let solver = null;
let failed = null;
const ready = createSolverH18({
  locateFile: (file) => BASE + file + '?v=' + VERSION,
  print: () => {},
  printErr: () => {},
})
  .then((m) => {
    m.ccall('mg_init', 'number', ['string'], ['/model.bin']);
    solver = m;
    postMessage({ type: 'ready' });
  })
  .catch((e) => {
    failed = String((e && e.message) || e);
  });

let queue = Promise.resolve();
self.onmessage = (e) => {
  const d = e.data || {};
  if (d.type !== 'make') return;
  queue = queue.then(async () => {
    await ready;
    if (!solver) {
      postMessage({ type: 'error', id: d.id, message: failed || 'solver not loaded' });
      return;
    }
    try {
      const json = solver.ccall('mg_solve', 'string', ['string', 'number', 'number', 'number', 'number'], [randomState().join(','), 1, BEAM, BEAM, BEAM]);
      const r = JSON.parse(json);
      if (!r.ok || typeof r.inverse !== 'string') throw new Error(r.error || 'no solution');
      postMessage({ type: 'scramble', id: d.id, moves: r.inverse });
    } catch (err) {
      postMessage({ type: 'error', id: d.id, message: String((err && err.message) || err) });
    }
  });
};
